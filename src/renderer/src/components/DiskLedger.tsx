import { useSiftStore } from '../store'
import { formatBytes } from '../lib/format'
import { trashBytes } from '../lib/selection'
import { riskTotals } from '@shared/reclaimable'
import { bin } from '../lib/platform'

export default function DiskLedger(): React.JSX.Element | null {
  const summary = useSiftStore((s) => s.summary)

  if (!summary) return null

  const totals = riskTotals(summary.categories)
  const trash = trashBytes(summary)
  const free = summary.volumeFreeBytes
  const used = Math.max(summary.volumeTotalBytes - free, 0)
  const otherUsed = Math.max(used - summary.reclaimableBytes - totals.review - trash, 0)

  const segments = [
    { label: 'Safe', bytes: totals.safe, color: 'var(--sift-safe)' },
    { label: 'Caution', bytes: totals.caution, color: 'var(--sift-caution)' },
    { label: 'Review', bytes: totals.review, color: 'var(--sift-review)' },
    ...(trash > 0 ? [{ label: bin, bytes: trash, color: 'var(--sift-text-muted)' }] : []),
    { label: 'Everything else', bytes: otherUsed, color: '#3a4152' },
    { label: 'Free', bytes: free, color: 'transparent' }
  ]

  return (
    <section
      aria-label="Startup disk"
      className="space-y-3 rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)] px-4 py-3.5"
    >
      <div
        aria-hidden="true"
        className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[#1e222c]"
      >
        {segments.map((s) => (
          <div key={s.label} style={{ flex: `${s.bytes} 1 0`, background: s.color }} />
        ))}
      </div>
      <dl className="flex flex-wrap justify-between gap-x-6 gap-y-3">
        {segments.map((s) => (
          <div key={s.label} className="flex flex-col gap-0.5">
            <dt className="flex items-center gap-1.5 text-[11.5px] text-[var(--sift-text-muted)]">
              <span
                aria-hidden="true"
                className="size-2 rounded-sm border"
                style={{
                  background: s.color,
                  borderColor: s.label === 'Free' ? 'var(--sift-text-muted)' : 'transparent'
                }}
              />
              {s.label}
            </dt>
            <dd className="text-[15px] font-semibold tabular-nums">{formatBytes(s.bytes)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
