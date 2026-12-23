import { formatBytes } from '../lib/format'
import { bin } from '../lib/platform'
import { trashBytes } from '../lib/selection'
import { useSiftStore } from '../store'

/** Moving files frees nothing by itself, so the last step stays on screen until it is done. */
export default function MovedCard(): React.JSX.Element | null {
  const lastMove = useSiftStore((s) => s.lastMove)
  const summary = useSiftStore((s) => s.summary)
  const openTrash = useSiftStore((s) => s.openTrash)
  const emptyTrash = useSiftStore((s) => s.emptyTrash)

  if (!lastMove) return null
  // The Trash category can be absent, so never claim less than what was just moved.
  const total = Math.max(trashBytes(summary), lastMove.bytes)
  const earlier = total - lastMove.bytes

  return (
    <section
      aria-labelledby="moved-h"
      className="overflow-hidden rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)]"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 p-5">
        <div className="min-w-0 flex-[1_1_340px] space-y-1.5">
          <p className="text-[12.5px] text-[var(--sift-text-muted)]">
            Moved {lastMove.count} item(s) to {bin}
          </p>
          <h1
            id="moved-h"
            className="text-[32px] font-semibold leading-tight tracking-tight tabular-nums"
          >
            Empty the {bin} to get {formatBytes(total)} back
          </h1>
          <p className="text-[13px] text-[var(--sift-text-muted)]">
            Nothing is freed yet. Until you empty it, you can put any of this back.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={openTrash}
            className="rounded-lg border border-[var(--sift-border)] px-3.5 py-2 text-[12.5px] hover:bg-white/5"
          >
            Open {bin}
          </button>
          <button
            onClick={emptyTrash}
            className="rounded-lg bg-[var(--sift-review)] px-4 py-2 text-[12.5px] font-medium text-black"
          >
            Empty {bin}…
          </button>
        </div>
      </div>
      <ul className="max-h-60 divide-y divide-[var(--sift-border)] overflow-y-auto border-t border-[var(--sift-border)] text-[13px]">
        {lastMove.rows.map((r) => (
          <li key={r.label + r.note} className="flex justify-between gap-3 px-5 py-2">
            <span className="min-w-0 truncate" title={`${r.label} · ${r.note}`}>
              {r.label}{' '}
              <span className="text-[12.5px] text-[var(--sift-text-muted)]">· {r.note}</span>
            </span>
            <span className="shrink-0 tabular-nums text-[var(--sift-text-muted)]">
              {r.bytes > 0 ? formatBytes(r.bytes) : 'size unknown'}
            </span>
          </li>
        ))}
        {earlier > 0 && (
          <li className="flex justify-between gap-3 px-5 py-2 text-[var(--sift-text-muted)]">
            <span>Already in the {bin} before this</span>
            <span className="shrink-0 tabular-nums">{formatBytes(earlier)}</span>
          </li>
        )}
      </ul>
    </section>
  )
}
