import { formatBytes } from '../lib/format'
import { bin } from '../lib/platform'
import { knownSizes, sumSizes, trashBytes } from '../lib/selection'
import { useSiftStore } from '../store'

export default function SelectionBar(): React.JSX.Element | null {
  const summary = useSiftStore((s) => s.summary)
  const folderCache = useSiftStore((s) => s.folderCache)
  const selected = useSiftStore((s) => s.selected)
  const clearSelected = useSiftStore((s) => s.clearSelected)
  const setActiveView = useSiftStore((s) => s.setActiveView)

  if (!summary || selected.size === 0) return null
  const bytes = sumSizes(selected, knownSizes({ summary, folderCache }))
  const free = summary.volumeFreeBytes

  return (
    <div
      role="region"
      aria-label="Selection"
      className="sticky bottom-0 -mx-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--sift-border)] bg-[var(--sift-surface)]/95 px-8 py-3 backdrop-blur"
    >
      <div className="tabular-nums">
        <p className="text-[13px] font-semibold">
          {selected.size} item(s) · {formatBytes(bytes)} selected
        </p>
        <p className="text-[12px] text-[var(--sift-text-muted)]">
          {formatBytes(free)} free now, about {formatBytes(free + trashBytes(summary) + bytes)} once
          the {bin} is emptied
        </p>
      </div>
      <div className="flex gap-2">
        <button
          onClick={clearSelected}
          className="rounded-lg px-3 py-2 text-[12.5px] text-[var(--sift-text-muted)] hover:text-[var(--sift-text)]"
        >
          Deselect
        </button>
        <button
          onClick={() => setActiveView('review')}
          className="rounded-lg bg-[var(--sift-review)] px-4 py-2 text-[12.5px] font-medium text-black"
        >
          Review {selected.size} item(s)
        </button>
      </div>
    </div>
  )
}
