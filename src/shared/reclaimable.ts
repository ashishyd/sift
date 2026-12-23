import type { CategoryResult, RiskLevel, ScanSummary } from './types'

/**
 * Sum reclaimable space across categories, excluding Trash (already deleted) and "review"
 * categories (the user's own files, which Sift only points at). Never double-counts the same path if it appears in more than one category.
 *
 * Uses listed items for path identity; when a category's totalSizeBytes exceeds
 * the sum of its listed items (200-item cap), the uncapped remainder is added
 * once per category after unique listed paths are accounted for.
 */
export function computeReclaimableBytes(categories: CategoryResult[]): number {
  const counted = categories.filter((c) => c.id !== 'trash' && c.risk !== 'review')
  const listed = new Set(counted.flatMap((c) => c.items.map((i) => i.path)))
  const seen = new Set<string>()
  let total = 0

  for (const c of counted) {
    let listedSum = 0
    for (const item of c.items) {
      listedSum += item.sizeBytes
      // A file inside a listed folder is already part of that folder's size.
      if (seen.has(item.path) || hasAncestorIn(item.path, listed)) continue
      seen.add(item.path)
      total += item.sizeBytes
    }

    // Uncapped remainder (items beyond the UI list) can't be path-deduped;
    // add it once so totals stay honest when the list is truncated.
    const remainder = c.totalSizeBytes - listedSum
    if (remainder > 0) total += remainder
  }

  return total
}

/** True when a parent folder of `path` is in the set. Handles both separators. */
function hasAncestorIn(path: string, set: Set<string>): boolean {
  for (let i = path.length - 1; i > 0; i--) {
    if ((path[i] === '/' || path[i] === '\\') && set.has(path.slice(0, i))) return true
  }
  return false
}

/**
 * Drop `gone` paths, and anything inside them, from a category. The total is reduced by what was
 * dropped, never re-summed: a capped category's total also covers items that are not listed.
 */
export function withoutPaths(c: CategoryResult, gone: Set<string>): CategoryResult {
  const items: CategoryResult['items'] = []
  let removedBytes = 0
  for (const item of c.items) {
    if (gone.has(item.path) || hasAncestorIn(item.path, gone)) removedBytes += item.sizeBytes
    else items.push(item)
  }
  return {
    ...c,
    items,
    totalSizeBytes: Math.max(0, c.totalSizeBytes - removedBytes),
    matchedItemCount: Math.max(
      0,
      (c.matchedItemCount ?? c.items.length) - (c.items.length - items.length)
    )
  }
}

/** Moved files still take up space, so the Trash category grows by what was moved into it. */
export function withTrashGrown(
  categories: CategoryResult[],
  bytes: number,
  count: number
): CategoryResult[] {
  return categories.map((c) =>
    c.id === 'trash'
      ? {
          ...c,
          totalSizeBytes: c.totalSizeBytes + bytes,
          matchedItemCount: (c.matchedItemCount ?? c.items.length) + count,
          missing: false
        }
      : c
  )
}

/** A summary with a fresh free-space reading for the startup disk. 0 means the reading failed. */
export function withFreeBytes(summary: ScanSummary, freeBytes: number): ScanSummary {
  if (freeBytes <= 0) return summary
  return {
    ...summary,
    volumeFreeBytes: freeBytes,
    volumes: summary.volumes?.map((v, i) => (i === 0 ? { ...v, freeBytes } : v))
  }
}

/**
 * Cache children under ~/Library/Caches that have their own dedicated category.
 * Scanning them again under App Caches would double-count reclaimable space.
 */
export const USER_CACHES_DEDICATED_NAMES = new Set([
  'Homebrew',
  'Yarn',
  'Google',
  'Firefox',
  'com.apple.Safari',
  'CloudKit',
  'com.microsoft.edgemac',
  'company.thebrowser.Browser',
  'BraveSoftware',
  'CocoaPods',
  'pip'
])

/**
 * Category pairs that can report the same path. Prefer the more specific
 * category (first) and strip duplicates from the secondary (second).
 */
export const PATH_OVERLAP_PREFERENCE: Array<[string, string]> = [
  // Old Downloads is the clearer label for a Downloads file; Large Files is broader.
  ['downloads-old', 'large-files'],
  // Old Disk Images are more specific than both Old Downloads and Large Files.
  ['orphaned-dmgs', 'downloads-old'],
  ['orphaned-dmgs', 'large-files'],
  ['node-modules', 'large-files']
]

/** Remove paths from secondary categories that already appear in a preferred category. */
export function dedupeOverlappingCategoryPaths(results: CategoryResult[]): CategoryResult[] {
  const byId = new Map(results.map((c) => [c.id, c]))

  for (const [preferredId, secondaryId] of PATH_OVERLAP_PREFERENCE) {
    const preferred = byId.get(preferredId)
    const secondary = byId.get(secondaryId)
    if (!preferred || !secondary) continue

    const preferredPaths = new Set(preferred.items.map((i) => i.path))
    if (preferredPaths.size === 0) continue

    const next = withoutPaths(secondary, preferredPaths)
    byId.set(secondaryId, { ...next, missing: next.items.length === 0 && secondary.missing })
  }

  return results.map((c) => byId.get(c.id) ?? c)
}

/** Bytes per risk level, from each category's uncapped total. Trash and missing categories are skipped. */
export function riskTotals(categories: CategoryResult[]): Record<RiskLevel, number> {
  const totals: Record<RiskLevel, number> = { safe: 0, caution: 0, review: 0 }
  const counted = categories.filter((c) => c.id !== 'trash' && !c.missing)
  const listed = new Set(counted.flatMap((c) => c.items.map((i) => i.path)))
  for (const c of counted) {
    // A file inside a folder another category lists is already part of that folder's size.
    const nested = c.items.reduce(
      (n, i) => (hasAncestorIn(i.path, listed) ? n + i.sizeBytes : n),
      0
    )
    totals[c.risk] += Math.max(0, c.totalSizeBytes - nested)
  }
  return totals
}
