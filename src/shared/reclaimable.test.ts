import { describe, expect, it } from 'vitest'
import {
  computeReclaimableBytes,
  dedupeOverlappingCategoryPaths,
  riskTotals,
  withFreeBytes,
  withoutPaths,
  withTrashGrown
} from './reclaimable'
import type { CategoryResult, ScanSummary } from './types'

const cat = (
  id: string,
  risk: CategoryResult['risk'],
  totalSizeBytes: number,
  missing = false
): CategoryResult =>
  ({
    id,
    label: id,
    description: '',
    risk,
    items: [],
    totalSizeBytes,
    missing
  }) as unknown as CategoryResult

describe('riskTotals', () => {
  it('sums uncapped totals per risk and skips trash and missing categories', () => {
    const totals = riskTotals([
      cat('xcode-derived-data', 'safe', 100),
      cat('app-caches', 'safe', 50),
      cat('ios-device-support', 'caution', 30),
      cat('orphaned-dmgs', 'review', 20),
      cat('trash', 'safe', 999),
      cat('docker', 'caution', 400, true)
    ])
    expect(totals).toEqual({ safe: 150, caution: 30, review: 20 })
  })
})

const withItems = (id: string, items: Array<[string, number]>, extraBytes = 0): CategoryResult => ({
  ...cat(id, 'safe', items.reduce((s, [, b]) => s + b, 0) + extraBytes),
  matchedItemCount: items.length,
  items: items.map(([path, sizeBytes]) => ({
    path,
    name: path,
    sizeBytes,
    isDirectory: false,
    lastAccessed: null,
    lastModified: null
  }))
})

describe('withoutPaths', () => {
  it('keeps the unlisted remainder of a capped category', () => {
    const c = withItems('user-caches', [['/a/1', 100]], 500)
    expect(withoutPaths(c, new Set(['/elsewhere'])).totalSizeBytes).toBe(600)
    expect(withoutPaths(c, new Set(['/a/1'])).totalSizeBytes).toBe(500)
  })

  it('drops items inside a removed folder', () => {
    const c = withItems('large-files', [
      ['/d/proj/big.zip', 900],
      ['/d/project.zip', 5]
    ])
    const next = withoutPaths(c, new Set(['/d/proj']))
    expect(next.items.map((i) => i.path)).toEqual(['/d/project.zip'])
    expect(next.totalSizeBytes).toBe(5)
    expect(next.matchedItemCount).toBe(1)
  })
})

describe('nested paths', () => {
  const folder = withItems('downloads-old', [['/d/proj', 1000]])

  it('are counted once in the headline, whichever category holds the folder', () => {
    const file = withItems('orphaned-dmgs', [['/d/proj/app.dmg', 900]])
    expect(computeReclaimableBytes([file, folder])).toBe(1000)
    const win = [withItems('a', [['C:\\d\\p', 10]]), withItems('b', [['C:\\d\\p\\f', 4]])]
    expect(computeReclaimableBytes(win)).toBe(10)
  })

  it('leave the broader category when a preferred folder contains them', () => {
    const [, large] = dedupeOverlappingCategoryPaths([
      folder,
      withItems('large-files', [['/d/proj/big.zip', 900]])
    ])
    expect(large.items).toHaveLength(0)
    expect(large.totalSizeBytes).toBe(0)
  })
})

describe('headline total', () => {
  it('leaves out "review first" categories, including their unlisted remainder', () => {
    const photos: CategoryResult = {
      ...withItems('pictures', [['/p/lib', 100]], 50),
      risk: 'review'
    }
    const caches = withItems('user-caches', [['/c/a', 10]], 5)
    expect(computeReclaimableBytes([photos, caches])).toBe(15)
  })
})

describe('riskTotals with nested listings', () => {
  it('counts a file once when another category lists its folder', () => {
    const item = (path: string, sizeBytes: number): CategoryResult['items'][number] =>
      ({ path, sizeBytes }) as CategoryResult['items'][number]
    const totals = riskTotals([
      { ...cat('downloads-old', 'review', 500), items: [item('/d/old', 500)] },
      { ...cat('orphaned-dmgs', 'review', 90), items: [item('/d/old/app.dmg', 90)] }
    ])
    expect(totals.review).toBe(500)
  })
})

describe('withTrashGrown', () => {
  it('grows only the Trash and never the reclaimable total', () => {
    const before = [withItems('user-caches', [['/c/a', 10]]), withItems('trash', [['/t/x', 4]])]
    const after = withTrashGrown(before, 6, 2)
    expect(after[0]).toBe(before[0])
    expect(after[1]).toMatchObject({ totalSizeBytes: 10, matchedItemCount: 3, missing: false })
    expect(computeReclaimableBytes(after)).toBe(10)
  })
})

describe('withFreeBytes', () => {
  const summary = {
    volumeFreeBytes: 5,
    volumes: [{ freeBytes: 5 }, { freeBytes: 9 }]
  } as ScanSummary

  it('updates the startup disk only', () => {
    const next = withFreeBytes(summary, 8)
    expect(next.volumeFreeBytes).toBe(8)
    expect(next.volumes.map((v) => v.freeBytes)).toEqual([8, 9])
  })

  it('keeps the old value when the reading failed', () => {
    expect(withFreeBytes(summary, 0)).toBe(summary)
  })
})
