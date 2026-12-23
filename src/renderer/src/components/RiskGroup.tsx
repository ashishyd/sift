import clsx from 'clsx'
import type { CategoryResult, RiskLevel } from '@shared/types'
import { categoryHiddenStats } from '@shared/preferences'
import { firstSentence, formatBytes } from '../lib/format'
import { useSiftStore } from '../store'
import RiskBadge from './RiskBadge'

function CategoryLine({ category }: { category: CategoryResult }): React.JSX.Element {
  const selected = useSiftStore((s) => s.selected)
  const selectAllInCategory = useSiftStore((s) => s.selectAllInCategory)
  const openInExplore = useSiftStore((s) => s.openInExplore)
  const paths = category.items.map((i) => i.path)
  const picked = paths.filter((p) => selected.has(p)).length
  const hidden = categoryHiddenStats(category)

  return (
    <li className="flex items-center gap-3 border-t border-[var(--sift-border)] py-2.5 pl-10 pr-4">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={picked === paths.length}
          ref={(el) => {
            if (el) el.indeterminate = picked > 0 && picked < paths.length
          }}
          onChange={() => selectAllInCategory(paths)}
          className="shrink-0 accent-[var(--sift-accent)]"
        />
        <span className="truncate text-[13px]" title={category.description}>
          {category.label}{' '}
          <span className="text-[12.5px] text-[var(--sift-text-muted)]">
            · {firstSentence(category.description)}
          </span>
        </span>
      </label>
      <button
        onClick={() => openInExplore(category.id)}
        aria-label={`Show ${category.label} in Explore`}
        className="shrink-0 text-[12.5px] tabular-nums text-[var(--sift-text-muted)] hover:text-[var(--sift-text)] hover:underline"
      >
        {category.matchedItemCount ?? paths.length} item(s)
        {hidden.count > 0 && ` · ${paths.length} listed`}
      </button>
      <span className="w-16 shrink-0 text-right text-[13px] tabular-nums">
        {formatBytes(category.totalSizeBytes)}
      </span>
    </li>
  )
}

export default function RiskGroup({
  risk,
  title,
  hint,
  bytes,
  categories,
  open,
  onToggle,
  action
}: {
  risk: RiskLevel
  title: string
  hint: string
  bytes: number
  categories: CategoryResult[]
  open: boolean
  onToggle: () => void
  /** Shown in place of the size, which the action already states. */
  action?: React.ReactNode
}): React.JSX.Element {
  const selected = useSiftStore((s) => s.selected)
  const picked = categories.flatMap((c) => c.items).filter((i) => selected.has(i.path)).length

  return (
    <section aria-label={title} className="border-t border-[var(--sift-border)] first:border-t-0">
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <button
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <svg
            aria-hidden="true"
            className={clsx(
              'size-3 shrink-0 text-[var(--sift-text-muted)] transition-transform',
              open && 'rotate-90'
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
          <span className="min-w-0 space-y-0.5">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-[15px] font-semibold">{title}</span>
              <RiskBadge risk={risk} />
            </span>
            <span className="block text-[12.5px] text-[var(--sift-text-muted)]">
              {hint}
              {!open && picked > 0 && ` · ${picked} selected`}
            </span>
          </span>
        </button>
        {action ?? (
          <span className="shrink-0 text-[15px] font-semibold tabular-nums">
            {formatBytes(bytes)}
          </span>
        )}
      </div>
      {open && (
        <ul>
          {categories.map((c) => (
            <CategoryLine key={c.id} category={c} />
          ))}
        </ul>
      )}
    </section>
  )
}
