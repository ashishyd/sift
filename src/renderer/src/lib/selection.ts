import type {
  AiAppsReport,
  CategoryResult,
  DuplicatesResult,
  FolderListing,
  ScanSummary
} from '@shared/types'
import { splitPath } from './paths'

interface Known {
  summary: ScanSummary | null
  folderCache: Record<string, FolderListing>
  duplicates?: DuplicatesResult | null
  aiApps?: AiAppsReport | null
}

/** Size of every path the app has listed, from any tab. Scan results win over the other sources. */
export function knownSizes({
  summary,
  folderCache,
  duplicates,
  aiApps
}: Known): Map<string, number> {
  const sizes = new Map<string, number>()
  duplicates?.groups.forEach((g) => g.files.forEach((f) => sizes.set(f, g.sizeBytes)))
  aiApps?.apps.forEach((a) => a.components.forEach((c) => sizes.set(c.path, c.sizeBytes)))
  Object.values(folderCache).forEach((l) =>
    l.entries.forEach((i) => sizes.set(i.path, i.sizeBytes))
  )
  summary?.categories.forEach((c) => c.items.forEach((i) => sizes.set(i.path, i.sizeBytes)))
  return sizes
}

export function sumSizes(paths: Iterable<string>, sizes: Map<string, number>): number {
  let total = 0
  for (const p of paths) total += sizes.get(p) ?? 0
  return total
}

export function trashBytes(summary: ScanSummary | null): number {
  return summary?.categories.find((c) => c.id === 'trash')?.totalSizeBytes ?? 0
}

/** Selected paths that a new scan still lists. */
export function stillListed(selected: Set<string>, summary: ScanSummary): Set<string> {
  const present = new Set(summary.categories.flatMap((c) => c.items.map((i) => i.path)))
  return new Set([...selected].filter((p) => present.has(p)))
}

export interface MovedRow {
  label: string
  note: string
  bytes: number
}

/** What a move contained, one row per category, biggest first. A lone item is shown by name. */
export function movedRows(
  paths: string[],
  categories: CategoryResult[],
  sizes: Map<string, number>
): MovedRow[] {
  const labelOf = new Map<string, string>()
  categories.forEach((c) => c.items.forEach((i) => labelOf.set(i.path, c.label)))
  const groups = new Map<string, string[]>()
  for (const p of paths) {
    const label = labelOf.get(p) ?? 'Other items'
    groups.set(label, [...(groups.get(label) ?? []), p])
  }
  return [...groups]
    .map(([label, list]) => {
      const { dir, name } = splitPath(list[0])
      return {
        label: list.length === 1 ? name : label,
        note: list.length === 1 ? `from ${dir}` : `${list.length} item(s)`,
        bytes: sumSizes(list, sizes)
      }
    })
    .sort((a, b) => b.bytes - a.bytes)
}
