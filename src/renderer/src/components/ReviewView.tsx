import { useState } from 'react'
import { firstSentence, formatBytes } from '../lib/format'
import { useSiftStore } from '../store'
import type { RiskLevel, ScanItem } from '@shared/types'
import { bin } from '../lib/platform'
import { splitPath } from '../lib/paths'
import { trashBytes } from '../lib/selection'

const GROUPS: { risk: RiskLevel; title: string; color: string }[] = [
  { risk: 'safe', title: 'Comes back on its own', color: 'text-[var(--sift-safe)]' },
  { risk: 'caution', title: 'Look before you clear', color: 'text-[var(--sift-caution)]' },
  {
    risk: 'review',
    title: `Your files · restore them from ${bin}`,
    color: 'text-[var(--sift-review)]'
  }
]

interface Row {
  item: ScanItem
  risk: RiskLevel
  why: string
  unknownSize: boolean
}

export default function ReviewView(): React.JSX.Element {
  const summary = useSiftStore((s) => s.summary)
  const selected = useSiftStore((s) => s.selected)
  const toggleSelected = useSiftStore((s) => s.toggleSelected)
  const trashSelected = useSiftStore((s) => s.trashSelected)
  const setActiveView = useSiftStore((s) => s.setActiveView)
  const folderCache = useSiftStore((s) => s.folderCache)
  const [checked, setChecked] = useState(false)
  /** What was selected on arrival. An unticked row stays on screen as kept, so it can be ticked again. */
  const [listed, setListed] = useState<string[]>(() => Array.from(selected))

  // `selected` is always included, because trashSelected moves every selected path, listed or not.
  const known = new Map<string, Row>()
  Object.values(folderCache).forEach((l) =>
    l.entries.forEach((i) =>
      known.set(i.path, { item: i, risk: 'review', why: 'Browsed in Explore', unknownSize: false })
    )
  )
  summary?.categories.forEach((c) =>
    c.items.forEach((i) =>
      known.set(i.path, {
        item: i,
        risk: c.risk,
        why: firstSentence(c.description),
        unknownSize: false
      })
    )
  )
  const allRows: Row[] = Array.from(new Set([...listed, ...selected])).map(
    (p) =>
      known.get(p) ?? {
        item: {
          path: p,
          name: splitPath(p).name,
          sizeBytes: 0,
          isDirectory: false,
          lastAccessed: null,
          lastModified: null
        },
        risk: 'review',
        why: 'Not in the scan results',
        unknownSize: true
      }
  )
  const rows = allRows.filter((r) => selected.has(r.item.path))
  const keptCount = allRows.length - rows.length
  const total = rows.reduce((s, r) => s + r.item.sizeBytes, 0)
  const freeNow = summary?.volumes?.[0]?.freeBytes
  const needsAck = rows.some((r) => r.risk === 'review')
  const canMove = rows.length > 0 && (!needsAck || checked)

  const toggle = (row: Row): void => {
    // Adding one of your own files back needs a fresh look, so the confirmation starts over.
    if (row.risk === 'review' && !selected.has(row.item.path)) setChecked(false)
    toggleSelected(row.item.path)
  }

  const move = async (): Promise<void> => {
    const before = new Set(selected)
    await trashSelected()
    const after = useSiftStore.getState().selected
    // Drop what moved, so a partly failed move does not show moved rows as kept.
    setListed((prev) => prev.filter((p) => !before.has(p) || after.has(p)))
    if (after.size === 0) setActiveView('dashboard')
  }

  return (
    <div className="flex flex-wrap items-start gap-6">
      <section className="min-w-0 flex-[999_1_440px] space-y-3.5 pb-6">
        <header className="space-y-1">
          <button
            onClick={() => setActiveView('dashboard')}
            className="text-[12.5px] text-[var(--sift-text-muted)] hover:text-[var(--sift-text)]"
          >
            ← Overview
          </button>
          <h1 className="text-[32px] font-semibold leading-tight tracking-tight">
            What happens to each item
          </h1>
          <p className="text-[13px] text-[var(--sift-text-muted)]">
            Grouped by what it costs you to get it back.
          </p>
        </header>
        {allRows.length === 0 && (
          <p className="text-[13px] text-[var(--sift-text-muted)]">
            Nothing selected. Pick items on the Overview first.
          </p>
        )}
        {GROUPS.map((g) => {
          const list = allRows.filter((r) => r.risk === g.risk)
          const going = list.filter((r) => selected.has(r.item.path))
          if (list.length === 0) return null
          return (
            <section
              key={g.risk}
              aria-label={g.title}
              className="overflow-hidden rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)]"
            >
              <div className="flex items-baseline justify-between gap-3 px-4 py-3">
                <h2 className="text-[15px] font-semibold">
                  <span aria-hidden="true" className={g.color}>
                    ●{' '}
                  </span>
                  {g.title}
                </h2>
                <span className="text-[13px] tabular-nums text-[var(--sift-text-muted)]">
                  {formatBytes(going.reduce((s, r) => s + r.item.sizeBytes, 0))}
                </span>
              </div>
              <ul className="divide-y divide-[var(--sift-border)] border-t border-[var(--sift-border)]">
                {list.map((row) => {
                  const { item, why, unknownSize } = row
                  const on = selected.has(item.path)
                  const cost = item.hint ? `Restore: ${item.hint}` : why
                  const consequence =
                    row.risk === 'review' ? `${splitPath(item.path).dir} · ${cost}` : cost
                  const ink = on ? '' : 'text-[var(--sift-text-muted)]'
                  return (
                    <li key={item.path} className="flex items-center gap-3 px-4 py-2">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => toggle(row)}
                          aria-label={`Move ${item.name} to ${bin}`}
                          className="shrink-0 accent-[var(--sift-accent)]"
                        />
                        <span className="min-w-0" title={item.path}>
                          <span className={`block truncate text-[13px] ${ink}`}>{item.name}</span>
                          <span className="block truncate text-[11.5px] text-[var(--sift-text-muted)]">
                            {on ? consequence : 'Kept. Stays where it is.'}
                          </span>
                        </span>
                      </label>
                      <span className={`shrink-0 text-[12.5px] tabular-nums ${ink}`}>
                        {unknownSize ? 'size unknown' : formatBytes(item.sizeBytes)}
                      </span>
                      <button
                        onClick={() => window.api.revealInFinder(item.path)}
                        aria-label={`Reveal ${item.name}`}
                        className="shrink-0 text-[11.5px] text-[var(--sift-text-muted)] hover:text-[var(--sift-text)]"
                      >
                        Reveal
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </section>

      <aside
        aria-labelledby="rv-sum"
        className="sticky top-6 min-w-0 flex-[1_1_260px] space-y-3 rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)] p-5"
      >
        <h2 id="rv-sum" className="text-[15px] font-semibold">
          Moving to {bin}
        </h2>
        <div className="text-[32px] font-semibold leading-tight tracking-tight tabular-nums">
          {formatBytes(total)}
        </div>
        <p className="text-[12.5px] text-[var(--sift-text-muted)]">
          {rows.length} item(s) going{keptCount > 0 && `, ${keptCount} kept`}
        </p>
        {freeNow !== undefined && (
          <dl className="space-y-1 text-[12.5px]">
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--sift-text-muted)]">Free now</dt>
              <dd className="tabular-nums">{formatBytes(freeNow)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--sift-text-muted)]">After emptying {bin}</dt>
              <dd className="tabular-nums">{formatBytes(freeNow + trashBytes(summary) + total)}</dd>
            </div>
          </dl>
        )}
        <p className="text-[12px] leading-relaxed text-[var(--sift-text-muted)]">
          Moving does not free space yet. You can put anything back until you empty the {bin}. Sift
          asks once more before it moves anything.
        </p>
        {needsAck && (
          <label className="flex items-center gap-2.5 rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)] px-3 py-2.5 text-[12.5px]">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="accent-[var(--sift-accent)]"
            />
            I checked the items under Your files
          </label>
        )}
        <button
          onClick={move}
          disabled={!canMove}
          className="w-full rounded-lg bg-[var(--sift-review)] px-4 py-2.5 text-[13px] font-medium text-black disabled:opacity-40"
        >
          {rows.length === 0
            ? 'Nothing ticked'
            : canMove
              ? `Move ${rows.length} item(s) to ${bin}…`
              : 'Check your files to continue'}
        </button>
      </aside>
    </div>
  )
}
