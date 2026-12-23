import { describe, expect, it } from 'vitest'
import { decideAlert, INITIAL_ALERT_STATE, type AlertInput, type AlertState } from './alerts'
import type { CategoryResult, ScanSnapshot, ScanSummary } from '../shared/types'

const GB = 1024 ** 3
const HOUR = 3_600_000
const NOW = Date.parse('2026-11-10T12:00:00Z')
const ago = (h: number): string => new Date(NOW - h * HOUR).toISOString()

const cat = (
  id: string,
  risk: CategoryResult['risk'],
  gb: number,
  denied = false
): CategoryResult => ({
  id,
  label: id,
  description: '',
  risk,
  totalSizeBytes: gb * GB,
  items: [],
  matchedItemCount: 0,
  missing: false,
  permissionDenied: denied
})
const scan = (...categories: CategoryResult[]): ScanSummary =>
  ({ categories }) as unknown as ScanSummary
const snap = (
  h: number,
  freeGb: number,
  categories: Record<string, number> = {}
): ScanSnapshot => ({
  at: ago(h),
  totalBytes: 500 * GB,
  freeBytes: freeGb * GB,
  categories
})

const decide = (
  freeGb: number,
  over: Partial<AlertInput> = {},
  state: Partial<AlertState> = {}
): ReturnType<typeof decideAlert> =>
  decideAlert({
    free: freeGb * GB,
    thresholdGb: 20,
    dropGb: 5,
    summary: null,
    history: [],
    now: NOW,
    state: { ...INITIAL_ALERT_STATE, ...state },
    ...over
  })

describe('space alerts', () => {
  it('quotes safe items only, and mentions a large Trash', () => {
    const summary = scan(
      cat('caches', 'safe', 12),
      cat('pics', 'review', 90),
      cat('trash', 'caution', 8)
    )
    const { alert } = decide(15, { summary })
    expect(alert?.body).toContain('12.0 GB')
    expect(alert?.body).toContain('Trash')
    expect(alert?.body).toContain('8.0 GB')
    expect(alert?.body).not.toContain('90')
    expect(alert?.urgent).toBe(true)
  })

  it('speaks again at 10 GB and at 5 GB without waiting a day, once each', () => {
    const first = decide(15)
    const ten = decide(9, {}, first.next)
    expect(ten.alert?.title).toContain('Almost full')
    expect(decide(8, {}, ten.next).alert).toBeNull()
    const five = decide(4, {}, ten.next)
    expect(five.alert?.title).toContain('Almost full')
    expect(decide(3, {}, five.next).alert).toBeNull()
  })

  it('arms the critical levels again after a clear recovery', () => {
    const five = decide(4)
    const recovered = decide(30, {}, five.next)
    expect(decide(4, {}, recovered.next).alert).not.toBeNull()
  })
})

describe('other alerts', () => {
  it('reports a sudden drop once, naming what grew', () => {
    const history = [snap(3, 80, { caches: 1 * GB }), snap(1, 70, { caches: 9 * GB })]
    const a = decide(70, { history, summary: scan(cat('caches', 'safe', 9)) })
    expect(a.alert?.title).toContain('10.0 GB')
    expect(a.alert?.body).toContain('caches')
    expect(decide(70, { history, now: NOW + 25 * HOUR }, a.next).alert).toBeNull()
  })

  it('ignores a slow or old loss', () => {
    expect(decide(70, { history: [snap(100, 80), snap(1, 70)] }).alert).toBeNull()
    expect(decide(70, { history: [snap(80, 80), snap(78, 70)] }).alert).toBeNull()
  })

  it('warns when the disk fills within a week', () => {
    const history = [snap(96, 60), snap(1, 30)]
    expect(decide(30, { history }).alert?.title).toContain('full in about')
  })

  it('reports lost access only for a folder that could be read before', () => {
    const denied = scan(cat('mail', 'review', 0, true))
    const first = decide(70, { summary: denied })
    expect(first.alert).toBeNull()
    const readable = decide(70, { summary: scan(cat('mail', 'review', 1)) }, first.next)
    expect(decide(70, { summary: denied }, readable.next).alert?.body).toContain('mail')
  })

  it('sends at most one non-urgent alert a day, then delivers the one it held', () => {
    const history = [snap(3, 80), snap(1, 70)]
    const held = decide(70, { history }, { lastExtraAt: NOW - HOUR, denied: [] })
    expect(held.alert).toBeNull()
    expect(held.next.dropAt).toBeNull()
  })
})

describe('weekly summary', () => {
  const lots = scan(cat('caches', 'safe', 12), cat('models', 'caution', 40))

  it('reports safe space once a week when nothing else is wrong', () => {
    const first = decide(100, { summary: lots, history: [snap(1, 100)] })
    expect(first.alert).toMatchObject({ title: '12.0 GB is safe to clear', urgent: false })
    const again = decide(100, {
      summary: lots,
      history: [snap(1, 100)],
      state: first.next,
      now: NOW + 48 * HOUR
    })
    expect(again.alert).toBeNull()
  })

  it('stays quiet below 10 GB or on an old scan', () => {
    const little = scan(cat('caches', 'safe', 9))
    expect(decide(100, { summary: little, history: [snap(1, 100)] }).alert).toBeNull()
    expect(decide(100, { summary: lots, history: [snap(30, 100)] }).alert).toBeNull()
  })
})

describe('snooze', () => {
  it('holds back ordinary alerts without marking them as sent', () => {
    const r = decide(15, {}, { snoozedUntil: NOW + HOUR })
    expect(r.alert).toBeNull()
    expect(r.next.armed).toBe(true)
  })

  it('still reports an almost full disk', () => {
    expect(decide(8, {}, { snoozedUntil: NOW + HOUR }).alert?.title).toMatch(/^Almost full/)
  })

  it('ends on its own', () => {
    const r = decide(15, {}, { snoozedUntil: NOW - 1 })
    expect(r.alert?.title).toMatch(/^Low disk space/)
    expect(r.next.snoozedUntil).toBeNull()
  })
})
