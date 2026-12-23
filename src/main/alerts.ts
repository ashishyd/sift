import { riskTotals } from '../shared/reclaimable'
import { categoryGrowth, daysUntilFull } from '../shared/growth'
import type { ScanSnapshot, ScanSummary } from '../shared/types'

/** Pure alert decisions: no electron, no clock, no files. spaceMonitor.ts delivers them. */

const GB = 1024 ** 3
const DAY_MS = 24 * 60 * 60 * 1000
/** While space stays low, remind at most this often. */
const REMIND_AFTER_MS = DAY_MS
/** Free space must climb this far above a level before its alert re-arms. */
const REARM_MARGIN = 1.1
const CRITICAL_LEVELS_GB = [10, 5]
/** Below this the Trash is not worth a mention. */
const TRASH_WORTH_MENTIONING = 5 * GB
const FILLING_DAYS = 7
/** Safe-to-clear space worth a weekly mention. */
const WEEKLY_MIN_SAFE = 10 * GB

export interface LowSpaceState {
  armed: boolean
  lastAlertAt: number | null
}

export interface AlertState extends LowSpaceState {
  /** Lowest critical level already reported. */
  criticalGb: number | null
  /** Last alert of any kind, so the non-urgent ones come at most once a day. */
  lastExtraAt: number | null
  /** Timestamp of the scan point whose drop was reported. */
  dropAt: string | null
  fillingAt: number | null
  weeklyAt: number | null
  /** Set from the menu bar. Holds back everything except "almost full". */
  snoozedUntil: number | null
  /** Categories macOS refused last time. null = no scan seen yet. */
  denied: string[] | null
}

export const INITIAL_ALERT_STATE: AlertState = {
  armed: true,
  lastAlertAt: null,
  criticalGb: null,
  lastExtraAt: null,
  dropAt: null,
  fillingAt: null,
  weeklyAt: null,
  snoozedUntil: null,
  denied: null
}

export interface Alert {
  title: string
  body: string
  /** Space is short: worth a rescan now. */
  urgent: boolean
}

export interface AlertInput {
  free: number
  thresholdGb: number
  dropGb: number
  summary: ScanSummary | null
  history: ScanSnapshot[]
  state: AlertState
  now: number
}

const gb = (bytes: number): string => `${(bytes / GB).toFixed(1)} GB`

/** Fire on crossing below, re-arm only after a clear recovery, and rate-limit reminders. */
export function evaluateAlert(
  freeBytes: number,
  thresholdBytes: number,
  state: LowSpaceState,
  now: number
): { alert: boolean; next: LowSpaceState } {
  if (freeBytes >= thresholdBytes * REARM_MARGIN)
    return { alert: false, next: { armed: true, lastAlertAt: null } }
  if (freeBytes >= thresholdBytes) return { alert: false, next: state }
  const due =
    state.armed || (state.lastAlertAt !== null && now - state.lastAlertAt >= REMIND_AFTER_MS)
  if (!due) return { alert: false, next: state }
  return { alert: true, next: { armed: false, lastAlertAt: now } }
}

/** At most one alert per call. Urgent space alerts skip the once-a-day limit of the others. */
export function decideAlert(i: AlertInput): { alert: Alert | null; next: AlertState } {
  const low = evaluateAlert(
    i.free,
    i.thresholdGb * GB,
    { armed: i.state.armed, lastAlertAt: i.state.lastAlertAt },
    i.now
  )
  const next: AlertState = { ...i.state, ...low.next }

  if (next.criticalGb !== null && i.free >= next.criticalGb * GB * REARM_MARGIN) {
    next.criticalGb = null
  }
  // The lowest level we are under. Levels at or above the user's own limit would only repeat it.
  const level = CRITICAL_LEVELS_GB.filter((l) => l < i.thresholdGb && i.free < l * GB).pop()
  const critical = level !== undefined && (next.criticalGb === null || level < next.criticalGb)

  if (next.snoozedUntil !== null && i.now >= next.snoozedUntil) next.snoozedUntil = null
  // Held back, not marked as sent: it goes out when the snooze ends.
  if (next.snoozedUntil !== null && !critical) return { alert: null, next: i.state }

  if (critical || low.alert) {
    if (critical) {
      next.criticalGb = level
      next.armed = false
      next.lastAlertAt = i.now
    }
    next.lastExtraAt = i.now
    return { alert: spaceAlert(i, critical), next }
  }

  return extraAlert(i, next)
}

function spaceAlert(i: AlertInput, critical: boolean): Alert {
  const categories = i.summary?.categories ?? []
  // Safe categories only: the rest needs a look first.
  const safe = riskTotals(categories).safe
  const trash = categories.find((c) => c.id === 'trash')?.totalSizeBytes ?? 0
  const lines = [
    safe > 0
      ? `About ${gb(safe)} of caches and build files is safe to clear.`
      : 'Open Sift to see what you can clear.'
  ]
  if (trash >= TRASH_WORTH_MENTIONING) lines.push(`Emptying the Trash frees ${gb(trash)}.`)
  return {
    title: `${critical ? 'Almost full' : 'Low disk space'} — ${gb(i.free)} free`,
    body: lines.join(' '),
    urgent: true
  }
}

function extraAlert(i: AlertInput, next: AlertState): { alert: Alert | null; next: AlertState } {
  const allowed = next.lastExtraAt === null || i.now - next.lastExtraAt >= DAY_MS
  const send = (title: string, body: string): { alert: Alert; next: AlertState } => {
    next.lastExtraAt = i.now
    return { alert: { title, body, urgent: false }, next }
  }
  const last = i.history[i.history.length - 1]
  const prev = i.history[i.history.length - 2]
  const fresh = !!last && i.now - Date.parse(last.at) <= DAY_MS

  const days = fresh ? daysUntilFull(i.history) : null
  const fillingDue = next.fillingAt === null || i.now - next.fillingAt >= FILLING_DAYS * DAY_MS
  if (allowed && days !== null && days <= FILLING_DAYS && fillingDue) {
    next.fillingAt = i.now
    return send(
      `Disk full in about ${Math.max(1, Math.round(days))} day(s)`,
      `${gb(i.free)} free now. Open Sift to see what grew.`
    )
  }

  if (
    allowed &&
    fresh &&
    prev &&
    last.at !== next.dropAt &&
    Date.parse(last.at) - Date.parse(prev.at) <= DAY_MS &&
    prev.freeBytes - last.freeBytes >= i.dropGb * GB
  ) {
    next.dropAt = last.at
    const grew = categoryGrowth(prev, last)[0]
    const label = i.summary?.categories.find((c) => c.id === grew?.id)?.label
    return send(
      `${gb(prev.freeBytes - last.freeBytes)} less free space`,
      label && grew.deltaBytes > 0
        ? `Biggest growth: ${label}, up ${gb(grew.deltaBytes)}.`
        : 'Open Sift to see what changed.'
    )
  }

  if (!i.summary) return { alert: null, next }

  const denied = i.summary.categories.filter((c) => c.permissionDenied)
  const ids = denied.map((c) => c.id)
  const before = i.state.denied
  const lost = before ? denied.filter((c) => !before.includes(c.id)) : []
  if (lost.length === 0) {
    next.denied = ids
  } else if (allowed) {
    next.denied = ids
    return send(
      'Sift can no longer read some folders',
      `Not readable: ${lost.map((c) => c.label).join(', ')}. Open Sift to fix access.`
    )
  } else {
    // Held back: stay "not yet told" so it is sent tomorrow.
    next.denied = ids.filter((id) => before?.includes(id))
  }

  // Last, so a problem alert always wins the day over good news.
  const safe = riskTotals(i.summary.categories).safe
  const weeklyDue = next.weeklyAt === null || i.now - next.weeklyAt >= 7 * DAY_MS
  if (allowed && fresh && weeklyDue && safe >= WEEKLY_MIN_SAFE) {
    next.weeklyAt = i.now
    return send(`${gb(safe)} is safe to clear`, 'Caches and build files. Open Sift to clear them.')
  }

  return { alert: null, next }
}
