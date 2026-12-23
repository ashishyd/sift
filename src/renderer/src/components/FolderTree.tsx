import { useState } from 'react'
import clsx from 'clsx'
import type { CategoryResult, RiskLevel, ScanItem } from '@shared/types'
import { categoryHiddenStats } from '@shared/preferences'
import { formatBytes, formatRelativeDate } from '../lib/format'
import { useSiftStore } from '../store'
import PermissionsBanner from './PermissionsBanner'
import SelectionBar from './SelectionBar'
import {
  matchesExploreFilter,
  narrowByName,
  newestModified,
  type ExploreFilter
} from '../lib/explore'

const RISK_BG: Record<RiskLevel, string> = {
  safe: 'bg-[var(--sift-safe)]',
  caution: 'bg-[var(--sift-caution)]',
  review: 'bg-[var(--sift-review)]'
}

const FILTERS: { id: ExploreFilter; label: string }[] = [
  { id: 'all', label: 'Everything' },
  { id: 'safe', label: 'Safe' },
  { id: 'caution', label: 'Caution' },
  { id: 'review', label: 'Review' },
  { id: 'untouched', label: '90+ days' }
]

const RISK_LABEL: Record<RiskLevel, string> = {
  safe: 'Safe to clear',
  caution: 'Use caution',
  review: 'Review first'
}

function Chevron({ expanded }: { expanded: boolean }): React.JSX.Element {
  return (
    <svg
      className={clsx(
        'size-3 shrink-0 text-[var(--sift-text-muted)] transition-transform',
        expanded && 'rotate-90'
      )}
      viewBox="0 0 24 24"
      fill="none"
    >
      <path
        d="M9 6l6 6-6 6"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function FolderIcon({ className }: { className?: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 20 16" className={clsx('size-4 shrink-0', className)} fill="currentColor">
      <path d="M1.5 2.5A1.5 1.5 0 0 1 3 1h4.5l1.7 1.7H17a1.5 1.5 0 0 1 1.5 1.5v9.3A1.5 1.5 0 0 1 17 15H3a1.5 1.5 0 0 1-1.5-1.5v-11Z" />
    </svg>
  )
}

function FileIcon(): React.JSX.Element {
  return (
    <svg viewBox="0 0 16 18" className="size-4 shrink-0 text-[var(--sift-text-muted)]" fill="none">
      <path
        d="M2 1.5h6.5L13 6v9.5a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path d="M8.5 1.5V6H13" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  )
}

function ItemNode({
  item,
  depth,
  parentBytes
}: {
  item: ScanItem
  depth: number
  parentBytes: number
}): React.JSX.Element {
  const selected = useSiftStore((s) => s.selected)
  const toggleSelected = useSiftStore((s) => s.toggleSelected)
  const ignoreItems = useSiftStore((s) => s.ignoreItems)
  const loadFolder = useSiftStore((s) => s.loadFolder)
  const folderCache = useSiftStore((s) => s.folderCache)
  const [expanded, setExpanded] = useState(false)
  const [loading, setLoading] = useState(false)
  const isSelected = selected.has(item.path)
  const listing = folderCache[item.path]
  const share =
    parentBytes > 0 ? Math.min(100, Math.round((item.sizeBytes / parentBytes) * 100)) : 0

  const toggleExpand = async (): Promise<void> => {
    if (!item.isDirectory) return
    if (expanded) {
      setExpanded(false)
      return
    }
    setExpanded(true)
    if (!listing) {
      setLoading(true)
      await loadFolder(item.path)
      setLoading(false)
    }
  }

  return (
    <div>
      <div
        className="flex items-center gap-2 py-1.5 pr-2 rounded-lg hover:bg-white/[0.03] group"
        style={{ paddingLeft: depth * 14 }}
      >
        {item.isDirectory ? (
          <button
            onClick={toggleExpand}
            aria-expanded={expanded}
            aria-label={`Show what is inside ${item.name}`}
            className="shrink-0 p-0.5"
          >
            <Chevron expanded={expanded} />
          </button>
        ) : (
          <span className="w-[18px] shrink-0" />
        )}
        <input
          type="checkbox"
          aria-label={`Select ${item.name}`}
          checked={isSelected}
          onChange={() => toggleSelected(item.path)}
          className="accent-[var(--sift-accent)] shrink-0"
        />
        {item.isDirectory ? <FolderIcon className="text-[var(--sift-text-muted)]" /> : <FileIcon />}
        <span className="text-[13px] truncate flex-1" title={item.path}>
          {item.name}
        </span>
        <div
          role="img"
          aria-label={`${share}% of parent`}
          className="h-1 w-16 shrink-0 overflow-hidden rounded-full bg-[#1e222c]"
        >
          <div className="h-1 bg-[var(--sift-text-muted)]" style={{ width: `${share}%` }} />
        </div>
        <span className="w-16 shrink-0 text-right text-[12.5px] tabular-nums text-[var(--sift-text-muted)]">
          {formatBytes(item.sizeBytes)}
        </span>
        <div className="relative w-[84px] shrink-0 text-right">
          <span className="block text-[12px] tabular-nums text-[var(--sift-text-muted)] group-focus-within:opacity-0 group-hover:opacity-0">
            {formatRelativeDate(item.lastModified)}
          </span>
          <div className="absolute inset-0 flex items-center justify-end gap-2 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
            <button
              onClick={() => window.api.revealInFinder(item.path)}
              aria-label={`Reveal ${item.name}`}
              className="text-[11px] text-[var(--sift-text-muted)] hover:text-[var(--sift-text)]"
            >
              Reveal
            </button>
            <button
              onClick={() => ignoreItems([item.path])}
              aria-label={`Ignore ${item.name}`}
              className="text-[11px] text-[var(--sift-text-muted)] hover:text-[var(--sift-text)]"
            >
              Ignore
            </button>
          </div>
        </div>
      </div>
      {expanded && item.isDirectory && (
        <div className="ml-[19px] border-l border-[var(--sift-border)]">
          {loading && (
            <p className="text-[12px] text-[var(--sift-text-muted)] py-1.5 pl-3">Loading…</p>
          )}
          {!loading && listing?.permissionDenied && (
            <p className="text-[12px] text-[var(--sift-caution)] py-1.5 pl-3">
              Permission denied for this folder.
            </p>
          )}
          {!loading &&
            listing?.entries.map((child) => (
              <ItemNode
                key={child.path}
                item={child}
                depth={depth + 1}
                parentBytes={item.sizeBytes}
              />
            ))}
          {!loading && listing && listing.entries.length === 0 && !listing.permissionDenied && (
            <p className="text-[12px] text-[var(--sift-text-muted)] py-1.5 pl-3">Empty folder</p>
          )}
        </div>
      )}
    </div>
  )
}

function CategoryRow({
  category,
  totalBytes,
  expanded,
  focused,
  onToggleExpand,
  onFocus
}: {
  category: CategoryResult
  totalBytes: number
  expanded: boolean
  focused: boolean
  onToggleExpand: () => void
  onFocus: () => void
}): React.JSX.Element {
  const selected = useSiftStore((s) => s.selected)
  const selectAllInCategory = useSiftStore((s) => s.selectAllInCategory)
  const paths = category.items.map((i) => i.path)
  const selectedCount = paths.filter((p) => selected.has(p)).length
  const allSelected = selectedCount === paths.length && paths.length > 0
  const someSelected = selectedCount > 0 && !allSelected
  const share =
    totalBytes > 0 ? Math.min(100, Math.round((category.totalSizeBytes / totalBytes) * 100)) : 0

  return (
    <div
      className={clsx(
        'flex items-center gap-2 rounded-lg pr-2 hover:bg-white/[0.03]',
        focused && 'bg-[var(--sift-surface-raised)]'
      )}
    >
      <button
        onClick={onToggleExpand}
        aria-expanded={expanded}
        aria-label={`Show what is inside ${category.label}`}
        className="shrink-0 p-1"
      >
        <Chevron expanded={expanded} />
      </button>
      <input
        type="checkbox"
        aria-label={`Select ${category.label}`}
        checked={allSelected}
        ref={(el) => {
          if (el) el.indeterminate = someSelected
        }}
        onChange={() => selectAllInCategory(paths)}
        className="shrink-0 accent-[var(--sift-accent)]"
      />
      <button
        onClick={onFocus}
        aria-pressed={focused}
        className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left"
      >
        <span
          aria-hidden="true"
          className={clsx('size-2 shrink-0 rounded-sm', RISK_BG[category.risk])}
        />
        <span className="min-w-0 flex-1 truncate text-[13px]" title={category.label}>
          {category.label}
        </span>
        <span className="sr-only">{RISK_LABEL[category.risk]}</span>
        <span
          role="img"
          aria-label={`${share}% of listed`}
          className="h-1 w-16 shrink-0 overflow-hidden rounded-full bg-[#1e222c]"
        >
          <span className="block h-1 bg-[var(--sift-text-muted)]" style={{ width: `${share}%` }} />
        </span>
        <span className="w-16 shrink-0 text-right text-[13px] tabular-nums">
          {formatBytes(category.totalSizeBytes)}
        </span>
        <span className="w-[84px] shrink-0 text-right text-[12px] tabular-nums text-[var(--sift-text-muted)]">
          {formatRelativeDate(newestModified(category))}
        </span>
      </button>
    </div>
  )
}

const RISK_CONSEQUENCE: Record<CategoryResult['risk'], string> = {
  safe: 'Rebuilds on its own',
  caution: 'Usually fine, skim the list first',
  review: 'Your files: check each one'
}

function KnowPanel({ category }: { category: CategoryResult | null }): React.JSX.Element {
  const selected = useSiftStore((s) => s.selected)
  const selectAllInCategory = useSiftStore((s) => s.selectAllInCategory)
  const allSelected = category?.items.every((i) => selected.has(i.path)) ?? false
  const newest = category?.items.reduce<string>(
    (m, i) => (i.lastModified && i.lastModified > m ? i.lastModified : m),
    ''
  )
  const biggest = category?.items[0]
  const consequence = biggest?.hint ?? (category ? RISK_CONSEQUENCE[category.risk] : '')
  return (
    <aside
      aria-labelledby="know-h"
      className="sticky top-6 min-w-0 flex-[1_1_250px] space-y-3 rounded-xl border max-[985px]:static max-[985px]:order-first border-[var(--sift-border)] bg-[var(--sift-surface)] p-5"
    >
      <span className="text-[11.5px] text-[var(--sift-text-muted)]">Know before you clear</span>
      {!category ? (
        <p id="know-h" className="text-[12.5px] text-[var(--sift-text-muted)]">
          Click a category to see what it is and what happens if you clear it.
        </p>
      ) : (
        <>
          <h2 id="know-h" className="text-[15px] font-semibold">
            {category.label}
          </h2>
          <div className="flex items-center gap-2 text-[12.5px] text-[var(--sift-text-muted)]">
            <span
              aria-hidden="true"
              className={clsx('size-2 rounded-sm', RISK_BG[category.risk])}
            />
            {RISK_LABEL[category.risk]} ·{' '}
            <span className="tabular-nums">{formatBytes(category.totalSizeBytes)}</span> ·{' '}
            {category.matchedItemCount ?? category.items.length} item(s)
          </div>
          <p className="text-[13px] leading-relaxed">{category.description}</p>
          <p className="text-[12.5px]">
            <span className="text-[var(--sift-text-muted)]">If you clear it: </span>
            {consequence}
          </p>
          {newest && (
            <p className="text-[12.5px] text-[var(--sift-text-muted)]">
              Newest item touched {formatRelativeDate(newest)}
            </p>
          )}
          {category.permissionDenied && (
            <p className="text-[12.5px] text-[var(--sift-caution)]">
              macOS refused part of this folder, so the size may be low.
            </p>
          )}
          {biggest && (
            <p
              className="truncate font-mono text-[11.5px] text-[var(--sift-text-muted)]"
              title={biggest.path}
            >
              {biggest.path}
            </p>
          )}
          {biggest && (
            <button
              onClick={() => window.api.revealInFinder(biggest.path)}
              className="text-[12.5px] text-[var(--sift-text-muted)] hover:text-[var(--sift-text)]"
            >
              Reveal the largest
            </button>
          )}
          {category.id !== 'trash' && (
            <button
              onClick={() => selectAllInCategory(category.items.map((i) => i.path))}
              className="w-full rounded-lg bg-[var(--sift-accent-soft)] px-3 py-2 text-[12.5px] font-medium text-[var(--sift-accent)]"
            >
              {allSelected ? 'Deselect all' : `Select all ${category.items.length} listed`}
            </button>
          )}
        </>
      )}
    </aside>
  )
}

export default function FolderTree(): React.JSX.Element {
  const summary = useSiftStore((s) => s.summary)
  const runScan = useSiftStore((s) => s.runScan)
  const isScanning = useSiftStore((s) => s.isScanning)
  const focusId = useSiftStore((s) => s.exploreCategory)
  const setFocusId = useSiftStore((s) => s.setExploreCategory)
  const emptyTrash = useSiftStore((s) => s.emptyTrash)
  // Opened from the Overview or the palette: start with that category expanded.
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(focusId ? [focusId] : []))
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ExploreFilter>('all')

  if (!summary) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center gap-3">
        <p className="text-[13px] text-[var(--sift-text-muted)]">
          Scan your Mac first to explore what Sift found, folder by folder.
        </p>
        <button
          onClick={runScan}
          disabled={isScanning}
          className="rounded-lg bg-[var(--sift-accent)] px-4 py-2 text-[13px] font-medium text-black disabled:opacity-50"
        >
          {isScanning ? 'Scanning…' : 'Scan my Mac'}
        </button>
      </div>
    )
  }

  const categories = summary.categories
    .filter((c) => !c.missing && c.items.length > 0)
    .slice()
    .sort((a, b) => b.totalSizeBytes - a.totalSizeBytes)

  if (categories.length === 0) {
    return (
      <p className="text-[13px] text-[var(--sift-text-muted)]">
        Nothing found in the places Sift checks — your Mac looks clean.
      </p>
    )
  }

  const toggleExpand = (id: string): void => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // Trash has its own Empty button, so it stays out of the tiles, totals and filters.
  const visible = categories
    .filter((c) => c.id !== 'trash' && matchesExploreFilter(c, filter))
    .flatMap((c) => narrowByName(c, query) ?? [])
  const visibleBytes = visible.reduce((s, c) => s + c.totalSizeBytes, 0)
  const allExpanded = visible.length > 0 && visible.every((c) => expanded.has(c.id))
  const trashCategory = summary.categories.find((c) => c.id === 'trash' && c.totalSizeBytes > 0)

  return (
    <div className="flex min-h-[calc(100vh-24px)] flex-col">
      <div className="grow space-y-3.5 pb-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h1 className="text-[16px] font-semibold">Explore</h1>
            <p className="text-[12.5px] text-[var(--sift-text-muted)]">
              Largest first. Click a category to see what clearing it costs you.
            </p>
          </div>
          <button
            onClick={() => setExpanded(allExpanded ? new Set() : new Set(visible.map((c) => c.id)))}
            className="rounded-lg border border-[var(--sift-border)] px-3 py-1.5 text-[12.5px] hover:bg-white/5"
          >
            {allExpanded ? 'Collapse all' : 'Expand all'}
          </button>
        </header>

        <PermissionsBanner />

        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter">
          <input
            type="search"
            aria-label="Filter by name"
            placeholder="Filter by name"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-[1_1_180px] rounded-lg border border-[var(--sift-border)] bg-[var(--sift-surface)] px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[var(--sift-accent)]"
          />
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={clsx(
                'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px]',
                filter === f.id
                  ? 'bg-[var(--sift-accent-soft)] font-medium text-[var(--sift-accent)]'
                  : 'text-[var(--sift-text-muted)] hover:text-[var(--sift-text)]'
              )}
            >
              {f.id !== 'all' && f.id !== 'untouched' && (
                <span aria-hidden="true" className={clsx('size-2 rounded-sm', RISK_BG[f.id])} />
              )}
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-[999_1_440px] rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)] p-2">
            <div className="flex items-center gap-2 pr-2 pb-1 text-[11px] text-[var(--sift-text-muted)]">
              <span className="flex-1 pl-[45px]">Name</span>
              <span className="w-16 shrink-0">Share</span>
              <span className="w-16 shrink-0 text-right">Size</span>
              <span className="w-[84px] shrink-0 text-right">Last touched</span>
            </div>
            {visible.length === 0 && (
              <p className="px-2 py-3 text-[12.5px] text-[var(--sift-text-muted)]">
                Nothing matches this filter.
              </p>
            )}
            {visible.map((category) => {
              // A name that only matched items is no use while they are folded away.
              const isExpanded = expanded.has(category.id) || !categories.includes(category)
              const hidden = categoryHiddenStats(category)
              return (
                <div key={category.id}>
                  <CategoryRow
                    category={category}
                    totalBytes={visibleBytes}
                    expanded={isExpanded}
                    focused={category.id === focusId}
                    onToggleExpand={() => toggleExpand(category.id)}
                    onFocus={() => setFocusId(category.id)}
                  />
                  {isExpanded && (
                    <div className="ml-[19px] pl-2 border-l border-[var(--sift-border)] mb-1">
                      {category.items.map((item) => (
                        <ItemNode
                          key={item.path}
                          item={item}
                          depth={0}
                          parentBytes={category.totalSizeBytes}
                        />
                      ))}
                      {hidden.count > 0 && (
                        <p className="text-[12px] text-[var(--sift-text-muted)] py-1.5 pl-7">
                          +{hidden.count} more ({formatBytes(hidden.bytes)}) — list capped; totals
                          include them
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <KnowPanel category={categories.find((c) => c.id === focusId) ?? null} />
        </div>

        {trashCategory && (
          <div className="flex justify-end pb-4">
            <button
              onClick={emptyTrash}
              className="px-2 py-1.5 text-[12.5px] font-medium text-[var(--sift-review)] hover:underline"
            >
              Empty Trash permanently… ({formatBytes(trashCategory.totalSizeBytes)})
            </button>
          </div>
        )}
      </div>
      <SelectionBar />
    </div>
  )
}
