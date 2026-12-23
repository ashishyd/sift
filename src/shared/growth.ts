import type { ScanSnapshot, ScanSummary } from './types'

const MAX_SNAPSHOTS = 90
const MIN_GAP_MS = 60 * 60 * 1000
const DAY_MS = 86_400_000

/** Missing, permission-denied and timed-out categories are left out: their 0 would read as "shrank". */
export function snapshotOf(summary: ScanSummary): ScanSnapshot {
  const categories: Record<string, number> = {}
  for (const c of summary.categories) {
    if (!c.missing && !c.permissionDenied && !c.timedOut) categories[c.id] = c.totalSizeBytes
  }
  return {
    at: summary.scannedAt,
    totalBytes: summary.volumeTotalBytes,
    freeBytes: summary.volumeFreeBytes,
    categories
  }
}

/**
 * Newest last. A scan within an hour of the previous point refreshes its data but keeps its
 * timestamp, so frequent scans cannot slide one point forward forever and starve the history.
 */
export function appendSnapshot(list: ScanSnapshot[], snap: ScanSnapshot): ScanSnapshot[] {
  const last = list[list.length - 1]
  if (last && new Date(snap.at).getTime() - new Date(last.at).getTime() < MIN_GAP_MS) {
    return [...list.slice(0, -1), { ...snap, at: last.at }].slice(-MAX_SNAPSHOTS)
  }
  return [...list, snap].slice(-MAX_SNAPSHOTS)
}

export interface CategoryGrowth {
  id: string
  deltaBytes: number
}

/** Categories present in both snapshots, biggest growth first, shrinkage last. */
export function categoryGrowth(prev: ScanSnapshot, curr: ScanSnapshot): CategoryGrowth[] {
  return Object.keys(curr.categories)
    .filter((id) => id in prev.categories && curr.categories[id] !== prev.categories[id])
    .map((id) => ({ id, deltaBytes: curr.categories[id] - prev.categories[id] }))
    .sort((a, b) => b.deltaBytes - a.deltaBytes)
}

/** Older points would let one past clean-up hide a disk that is filling now. */
const FORECAST_DAYS = 7

/** Linear estimate over the last week. Null if under a day of data or not shrinking. */
export function daysUntilFull(list: ScanSnapshot[]): number | null {
  const last = list[list.length - 1]
  const recent = list.filter(
    (s) => Date.parse(last.at) - Date.parse(s.at) <= FORECAST_DAYS * DAY_MS
  )
  if (recent.length < 2) return null
  const first = recent[0]
  const days = (new Date(last.at).getTime() - new Date(first.at).getTime()) / DAY_MS
  const lostPerDay = (first.freeBytes - last.freeBytes) / days
  if (days < 1 || !(lostPerDay > 0)) return null
  return last.freeBytes / lostPerDay
}
