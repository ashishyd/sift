import { useState } from 'react'
import { selectHasAi, useSiftStore } from '../store'
import { formatBytes, formatRelativeDate } from '../lib/format'
import { riskTotals } from '@shared/reclaimable'
import type { RiskLevel } from '@shared/types'
import { categoryHiddenStats } from '@shared/preferences'
import type { ScanProgressPayload, StepResult } from '@shared/scanProgress'
import DiskLedger from './DiskLedger'
import GrowthCard from './GrowthCard'
import MovedCard from './MovedCard'
import RiskGroup from './RiskGroup'
import SelectionBar from './SelectionBar'
import VolumesList from './VolumesList'
import AiPanel from './AiPanel'
import PermissionsBanner from './PermissionsBanner'
import { bin, isMac } from '../lib/platform'

const GROUPS: { risk: RiskLevel; title: string; hint: string }[] = [
  {
    risk: 'safe',
    title: 'Comes back on its own',
    hint: 'Caches and build output. Apps rebuild them when needed.'
  },
  {
    risk: 'caution',
    title: 'Look before you clear',
    hint: 'Usually fine. Each one costs you a download or a rebuild.'
  },
  {
    risk: 'review',
    title: 'Your files. Sift only points.',
    hint: 'Nothing here is chosen for you. Open each one.'
  }
]

const STEP_LABEL: Record<StepResult['state'], string> = {
  found: '',
  empty: 'Empty',
  missing: 'Not on this machine',
  denied: 'Not allowed',
  timeout: 'Took too long'
}

function StepRow({ result }: { result: StepResult }): React.JSX.Element {
  const warn = result.state === 'denied' || result.state === 'timeout' || result.partial
  return (
    <li className="flex items-center gap-2.5 px-4 py-2.5 text-[12.5px]">
      <span
        aria-hidden="true"
        className={
          'w-3.5 text-center ' +
          (warn ? 'text-[var(--sift-caution)]' : 'text-[var(--sift-text-muted)]')
        }
      >
        {warn ? '⚠' : result.state === 'found' ? '✓' : '–'}
      </span>
      <span
        className={
          'grow truncate ' + (result.state === 'found' ? '' : 'text-[var(--sift-text-muted)]')
        }
      >
        {result.label}
      </span>
      <span
        className={
          'tabular-nums ' + (warn ? 'text-[var(--sift-caution)]' : 'text-[var(--sift-text-muted)]')
        }
      >
        {result.state === 'found'
          ? `${formatBytes(result.sizeBytes)}${result.partial ? ' · partly read' : ''}`
          : STEP_LABEL[result.state]}
      </span>
    </li>
  )
}

function ScanBar({ progress }: { progress: ScanProgressPayload | null }): React.JSX.Element {
  const share = progress && progress.total > 0 ? (progress.done / progress.total) * 100 : 0
  return (
    <div
      role="progressbar"
      aria-label="Scan progress"
      aria-valuemin={0}
      aria-valuemax={progress?.total ?? 0}
      aria-valuenow={progress?.done ?? 0}
      className="h-1.5 overflow-hidden rounded-full bg-[#1e222c]"
    >
      <div className="h-1.5 bg-[var(--sift-accent)]" style={{ width: `${share}%` }} />
    </div>
  )
}

/** formatRelativeDate is day-granular; a fresh scan needs minutes. */
function scanAge(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  if (mins < 1440) return `${Math.floor(mins / 60)} h ago`
  return formatRelativeDate(iso)
}

export default function Dashboard(): React.JSX.Element {
  const summary = useSiftStore((s) => s.summary)
  const isScanning = useSiftStore((s) => s.isScanning)
  const progress = useSiftStore((s) => s.progress)
  const scanLog = useSiftStore((s) => s.scanLog)
  const openPrivacySettings = useSiftStore((s) => s.openPrivacySettings)
  const runScan = useSiftStore((s) => s.runScan)
  const cancelScan = useSiftStore((s) => s.cancelScan)
  const autoScanning = useSiftStore((s) => s.autoScanning)
  const pendingSummary = useSiftStore((s) => s.pendingSummary)
  const applyPendingSummary = useSiftStore((s) => s.applyPendingSummary)
  const lastMove = useSiftStore((s) => s.lastMove)
  const dismissLastMove = useSiftStore((s) => s.dismissLastMove)
  const trashPaths = useSiftStore((s) => s.trashPaths)
  const openTrash = useSiftStore((s) => s.openTrash)
  const emptyTrash = useSiftStore((s) => s.emptyTrash)
  const hasAi = useSiftStore(selectHasAi)
  const [openGroups, setOpenGroups] = useState<Set<RiskLevel>>(
    () => new Set<RiskLevel>(lastMove ? [] : ['safe'])
  )

  if (!summary && !isScanning) {
    return (
      <section className="mx-auto flex min-h-[70vh] max-w-[560px] flex-col justify-center gap-5">
        <div className="space-y-2">
          <h1 className="text-[32px] font-semibold leading-tight tracking-tight">
            See what&apos;s safe to clear before you clear it.
          </h1>
          <p className="text-[13px] leading-relaxed text-[var(--sift-text-muted)]">
            Sift measures caches, build files, old downloads and duplicates, then ranks each by how
            safe it is to remove.
          </p>
        </div>
        <ul className="divide-y divide-[var(--sift-border)] rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)]">
          <li className="px-4 py-2.5">
            <div className="text-[13px] font-medium">Everything goes to the {bin} first</div>
            <div className="text-[12.5px] text-[var(--sift-text-muted)]">
              Recoverable until you empty it yourself.
            </div>
          </li>
          <li className="px-4 py-2.5">
            <div className="text-[13px] font-medium">Every item has a risk level</div>
            <div className="flex gap-2.5 text-[12.5px]">
              <span className="text-[var(--sift-safe)]">Safe</span>
              <span className="text-[var(--sift-caution)]">Caution</span>
              <span className="text-[var(--sift-review)]">Review</span>
            </div>
          </li>
          <li className="px-4 py-2.5">
            <div className="text-[13px] font-medium">macOS may ask for folder access</div>
            <div className="text-[12.5px] text-[var(--sift-text-muted)]">
              Downloads, Desktop and Documents. Say no and Sift skips them, and tells you.
            </div>
          </li>
        </ul>
        <div>
          <button
            onClick={runScan}
            className="rounded-lg bg-[var(--sift-accent)] px-5 py-3 text-[13.5px] font-medium text-black hover:opacity-90"
          >
            Scan my Mac
          </button>
        </div>
      </section>
    )
  }

  if (isScanning && !summary) {
    const denied = scanLog.filter((r) => r.state === 'denied' || (r.partial && !r.timedOut))
    return (
      <div className="flex flex-wrap items-start gap-6">
        <section aria-labelledby="scan-h" className="min-w-0 flex-[3_1_420px] space-y-4">
          <div className="space-y-1">
            {progress && (
              <p className="text-[12.5px] tabular-nums text-[var(--sift-text-muted)]">
                {progress.done} of {progress.total} categories read
              </p>
            )}
            <h1 id="scan-h" className="text-[32px] font-semibold leading-tight tracking-tight">
              Sifting your disk
            </h1>
            <p className="text-[13px] text-[var(--sift-text-muted)]">
              Reading sizes only. Nothing is moved until you choose.
            </p>
          </div>
          <ScanBar progress={progress} />
          {denied.length > 0 && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--sift-caution)]/30 bg-[var(--sift-caution)]/10 px-3.5 py-2.5 text-[12.5px]"
            >
              <span>
                <span aria-hidden="true" className="text-[var(--sift-caution)]">
                  ⚠{' '}
                </span>
                {isMac ? 'macOS' : 'Windows'} refused access to{' '}
                {denied.map((r) => r.label).join(', ')}. This scan will be marked incomplete.
              </span>
              <button
                onClick={() => openPrivacySettings('files')}
                className="font-medium text-[var(--sift-caution)] hover:underline"
              >
                Open privacy settings
              </button>
            </div>
          )}
          <ul className="divide-y divide-[var(--sift-border)] rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)]">
            {scanLog.map((r, idx) => (
              <StepRow key={`${r.label}-${idx}`} result={r} />
            ))}
            {progress && (
              <li className="flex items-center gap-2.5 px-4 py-2.5 text-[12.5px] font-medium">
                <span aria-hidden="true" className="w-3.5 text-center text-[var(--sift-accent)]">
                  ›
                </span>
                <span className="grow truncate">{progress.label}</span>
                <span className="text-[var(--sift-text-muted)]">Reading…</span>
              </li>
            )}
          </ul>
          <button
            onClick={cancelScan}
            className="px-1 py-2 text-[12.5px] text-[var(--sift-text-muted)] hover:text-[var(--sift-text)]"
          >
            Cancel scan
          </button>
        </section>
        <aside
          aria-labelledby="wait-h"
          className="min-w-0 flex-[1_1_240px] space-y-3 rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)] p-5"
        >
          <h2 id="wait-h" className="text-[15px] font-semibold">
            While you wait
          </h2>
          <ul className="space-y-2.5 text-[12.5px] leading-relaxed">
            <li>A scan only reads. Nothing moves until you press a button.</li>
            <li>Everything you clear goes to the {bin} first. You can put it back.</li>
            {hasAi && <li>Claude sees category names and sizes. Never paths or file contents.</li>}
          </ul>
          <p className="text-[12px] text-[var(--sift-text-muted)]">
            You can close this window. Sift keeps scanning from the {isMac ? 'menu bar' : 'tray'}.
          </p>
        </aside>
      </div>
    )
  }

  if (!summary) return <></>

  const visibleCategories = summary.categories.filter(
    (c) => !c.missing && c.items.length > 0 && c.id !== 'trash'
  )
  const totals = riskTotals(summary.categories)
  const trash = summary.categories.find((c) => c.id === 'trash')
  const safeItems = visibleCategories.filter((c) => c.risk === 'safe').flatMap((c) => c.items)
  const safeBytes = safeItems.reduce((s, i) => s + i.sizeBytes, 0)
  const safeCapped = visibleCategories.some(
    (c) => c.risk === 'safe' && categoryHiddenStats(c).count > 0
  )

  const clearSafe = async (): Promise<void> => {
    const labels = visibleCategories
      .filter((c) => c.risk === 'safe')
      .map((c) => {
        const listed = c.items.reduce((s, i) => s + i.sizeBytes, 0)
        return `• ${c.label}: ${formatBytes(listed)} (${c.items.length} item(s))`
      })
      .join('\n')
    const confirmed = await window.api.confirmTrash(
      safeItems.length,
      `${formatBytes(safeBytes)}\n\n${labels}`
    )
    if (!confirmed) return
    await trashPaths(
      safeItems.map((i) => i.path),
      { skipConfirm: true }
    )
  }

  const toggleGroup = (risk: RiskLevel): void =>
    setOpenGroups((prev) => {
      const next = new Set(prev)
      if (next.has(risk)) next.delete(risk)
      else next.add(risk)
      return next
    })

  return (
    <div className="flex min-h-[calc(100vh-24px)] flex-col">
      <div className="grow space-y-3.5 pb-5">
        {lastMove ? (
          <MovedCard />
        ) : (
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <h1 className="text-[32px] font-semibold leading-tight tracking-tight tabular-nums">
                {formatBytes(summary.reclaimableBytes)} can go
              </h1>
              <p className="text-[13px] text-[var(--sift-text-muted)]">
                {summary.reclaimableBytes > 0 && (
                  <>
                    <span className="text-[var(--sift-safe)]">{formatBytes(totals.safe)}</span> of
                    it rebuilds itself. The rest needs a look first.
                  </>
                )}
                {totals.review > 0 && ' Your own files are not counted.'}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[12.5px] text-[var(--sift-text-muted)]">
              <span title={new Date(summary.scannedAt).toLocaleString()}>
                Scanned {scanAge(summary.scannedAt)}
              </span>
              {autoScanning && !isScanning && <span aria-live="polite">Updating…</span>}
              {pendingSummary && (
                <button
                  onClick={applyPendingSummary}
                  className="text-[var(--sift-accent)] hover:underline"
                >
                  New scan ready · Show
                </button>
              )}
              <button
                onClick={runScan}
                disabled={isScanning}
                className="rounded-lg border border-[var(--sift-border)] px-3 py-1.5 text-[var(--sift-text)] hover:bg-white/5 disabled:opacity-50"
              >
                {isScanning ? 'Scanning…' : 'Rescan'}
              </button>
            </div>
          </header>
        )}

        {isScanning && (
          <section
            aria-label="Scan in progress"
            className="space-y-2 rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)] px-4 py-2.5 text-[12.5px]"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate tabular-nums">
                {progress ? `Reading ${progress.label}` : 'Starting the scan'}
                <span className="text-[var(--sift-text-muted)]">
                  {progress && ` · ${progress.done} of ${progress.total}`} · showing the last scan
                  until this one is done
                </span>
              </span>
              <button
                onClick={cancelScan}
                className="shrink-0 text-[var(--sift-text-muted)] hover:text-[var(--sift-text)]"
              >
                Cancel
              </button>
            </div>
            <ScanBar progress={progress} />
          </section>
        )}

        <DiskLedger />

        {!lastMove && trash && trash.totalSizeBytes > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)] px-4 py-2.5 text-[12.5px]">
            <span className="tabular-nums">
              {trash.permissionDenied || trash.timedOut ? 'At least ' : ''}
              {formatBytes(trash.totalSizeBytes)} is in the {bin}{' '}
              <span className="text-[var(--sift-text-muted)]">and still takes up space</span>
            </span>
            <span className="flex gap-4">
              <button
                onClick={openTrash}
                className="text-[var(--sift-text-muted)] hover:text-[var(--sift-text)]"
              >
                Open {bin}
              </button>
              <button
                onClick={emptyTrash}
                className="font-medium text-[var(--sift-review)] hover:underline"
              >
                Empty {bin}…
              </button>
            </span>
          </div>
        )}

        <PermissionsBanner />

        {lastMove && (
          <div className="flex items-baseline justify-between gap-3 pt-1">
            <h2 className="text-[16px] font-semibold tabular-nums">
              {formatBytes(summary.reclaimableBytes)} more can go
            </h2>
            <button
              onClick={dismissLastMove}
              className="text-[12.5px] text-[var(--sift-text-muted)] hover:text-[var(--sift-text)]"
            >
              Back to Overview
            </button>
          </div>
        )}

        {visibleCategories.length === 0 ? (
          <p className="text-[13px] text-[var(--sift-text-muted)]">
            {summary.categories.some((c) => c.permissionDenied || c.timedOut)
              ? 'Nothing found in the places Sift could read.'
              : 'Nothing found in the places Sift checks. Your disk looks clean.'}
          </p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)]">
            {GROUPS.map((g) => {
              const cats = visibleCategories
                .filter((c) => c.risk === g.risk)
                .sort((a, b) => b.totalSizeBytes - a.totalSizeBytes)
              if (cats.length === 0) return null
              return (
                <RiskGroup
                  key={g.risk}
                  risk={g.risk}
                  title={g.title}
                  hint={g.hint}
                  bytes={totals[g.risk]}
                  categories={cats}
                  open={openGroups.has(g.risk)}
                  onToggle={() => toggleGroup(g.risk)}
                  action={
                    g.risk === 'safe' ? (
                      <button
                        onClick={clearSafe}
                        className="shrink-0 rounded-lg bg-[var(--sift-accent)] px-3.5 py-2 text-[13px] font-medium tabular-nums text-black hover:opacity-90"
                      >
                        Clear {safeCapped ? '' : 'all '}
                        {formatBytes(safeBytes)}…
                      </button>
                    ) : undefined
                  }
                />
              )
            })}
          </div>
        )}

        <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] items-start gap-3.5">
          <GrowthCard />
          {hasAi && <AiPanel />}
        </div>
        {(summary.volumes?.length ?? 0) > 1 && <VolumesList volumes={summary.volumes} />}
      </div>
      <SelectionBar />
    </div>
  )
}
