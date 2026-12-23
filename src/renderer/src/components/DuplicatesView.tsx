import { useState } from 'react'
import { formatBytes } from '../lib/format'
import { copiesToMove, keeperOf } from '../lib/keeper'
import { useSiftStore } from '../store'
import { bin } from '../lib/platform'
import { splitPath } from '../lib/paths'

export default function DuplicatesView(): React.JSX.Element {
  const duplicates = useSiftStore((s) => s.duplicates)
  const isScanningDuplicates = useSiftStore((s) => s.isScanningDuplicates)
  const runDuplicateScan = useSiftStore((s) => s.runDuplicateScan)
  const trashPaths = useSiftStore((s) => s.trashPaths)
  const openPrivacySettings = useSiftStore((s) => s.openPrivacySettings)
  /** hash → path to keep (defaults to oldest / files[0]) */
  const [keepers, setKeepers] = useState<Record<string, string>>({})
  /** Folder whose copy wins in every group that has one, unless a group is set by hand. */
  const [keepFolder, setKeepFolder] = useState('')
  /** Groups the user unticked. New groups start ticked; the native dialog still asks first. */
  const [skipped, setSkipped] = useState<Set<string>>(new Set())
  const FOLDERS = ['Downloads', 'Documents', 'Desktop', 'Pictures']

  const toMove = duplicates ? copiesToMove(duplicates.groups, skipped, keepers, keepFolder) : []
  const included = duplicates?.groups.filter((g) => !skipped.has(g.hash)) ?? []
  const moveBytes = included.reduce((s, g) => s + g.sizeBytes * (g.files.length - 1), 0)

  const toggleGroup = (hash: string): void =>
    setSkipped((prev) => {
      const next = new Set(prev)
      if (next.has(hash)) next.delete(hash)
      else next.add(hash)
      return next
    })

  const fileCount = duplicates?.groups.reduce((n, g) => n + g.files.length, 0) ?? 0

  return (
    <div className="flex min-h-[calc(100vh-24px)] flex-col">
      <div className="grow space-y-3.5 pb-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            {duplicates ? (
              <>
                <h1 className="text-[32px] font-semibold leading-tight tracking-tight tabular-nums">
                  {formatBytes(duplicates.reclaimableBytes)} of copies
                </h1>
                <p className="text-[12.5px] text-[var(--sift-text-muted)] tabular-nums">
                  {`Up to this much, by keeping one copy of each · ${duplicates.groups.length} group(s) · ${fileCount} file(s)`}
                </p>
              </>
            ) : (
              <>
                <h1 className="text-[16px] font-semibold">Duplicate files</h1>
                <p className="text-[12.5px] text-[var(--sift-text-muted)]">
                  Exact-content duplicates in Desktop, Documents, Downloads and Pictures.
                </p>
              </>
            )}
          </div>
          <button
            onClick={runDuplicateScan}
            disabled={isScanningDuplicates}
            className={
              duplicates
                ? 'rounded-lg border border-[var(--sift-border)] px-3.5 py-2 text-[12.5px] hover:bg-white/5 disabled:opacity-50'
                : 'rounded-lg bg-[var(--sift-accent)] px-3.5 py-2 text-[13px] font-medium text-black disabled:opacity-50'
            }
          >
            {isScanningDuplicates ? 'Scanning…' : duplicates ? 'Rescan' : 'Scan for duplicates'}
          </button>
        </header>

        {!duplicates && !isScanningDuplicates && (
          <ul className="divide-y divide-[var(--sift-border)] rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)]">
            <li className="px-4 py-2.5">
              <div className="text-[13px] font-medium">What a scan reads</div>
              <div className="text-[12.5px] text-[var(--sift-text-muted)]">
                {FOLDERS.join(', ')}. Files are compared by size, then by content.
              </div>
            </li>
            <li className="px-4 py-2.5">
              <div className="text-[13px] font-medium">macOS may ask for folder access</div>
              <div className="text-[12.5px] text-[var(--sift-text-muted)]">
                Say no and Sift skips that folder, and tells you.
              </div>
            </li>
            <li className="px-4 py-2.5">
              <div className="text-[13px] font-medium">One copy always stays</div>
              <div className="text-[12.5px] text-[var(--sift-text-muted)]">
                The other copies go to the {bin}, recoverable until you empty it.
              </div>
            </li>
          </ul>
        )}

        {isScanningDuplicates && (
          <p aria-live="polite" className="text-[12.5px] text-[var(--sift-text-muted)]">
            Scanning…
          </p>
        )}

        {duplicates && (
          <section aria-label="Looked in" className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-[var(--sift-text-muted)]">Looked in</span>
            {FOLDERS.map((f) => (
              <span
                key={f}
                className="rounded-full border border-[var(--sift-border)] px-2.5 py-0.5 text-[11.5px] text-[var(--sift-text-muted)]"
              >
                {f}
              </span>
            ))}
          </section>
        )}

        {duplicates && duplicates.groups.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)] px-4 py-2.5 text-[12.5px]">
            <label htmlFor="keep-folder" className="text-[var(--sift-text-muted)]">
              Keep the copy in
            </label>
            <select
              id="keep-folder"
              value={keepFolder}
              onChange={(e) => {
                setKeepFolder(e.target.value)
                setKeepers({})
              }}
              className="rounded-md border border-[var(--sift-border)] bg-[var(--sift-bg)] px-2 py-1 text-[12.5px]"
            >
              <option value="">any folder</option>
              {FOLDERS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <span className="text-[var(--sift-text-muted)]">
              otherwise the oldest. One copy always stays.
            </span>
          </div>
        )}

        {duplicates?.permissionDenied && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--sift-caution)]/30 bg-[var(--sift-caution)]/10 px-3.5 py-2.5 text-[12.5px]"
          >
            <span>
              <span aria-hidden="true" className="text-[var(--sift-caution)]">
                ⚠{' '}
              </span>
              Some folders couldn&apos;t be fully read — results may be incomplete.
            </span>
            <button
              onClick={() => openPrivacySettings('files')}
              className="font-medium text-[var(--sift-caution)] hover:underline"
            >
              Open Privacy Settings
            </button>
          </div>
        )}

        <div className="space-y-3">
          {duplicates?.groups.map((group) => {
            const keeper = keeperOf(group, keepers, keepFolder)
            const on = !skipped.has(group.hash)
            const title = splitPath(group.files[0]).name
            const chosen = keepers[group.hash] === keeper && keeper !== group.files[0]
            const ruled = !chosen && keeper !== group.files[0]
            return (
              <fieldset
                key={group.hash}
                className="min-w-0 overflow-hidden rounded-xl border border-[var(--sift-border)] bg-[var(--sift-surface)] p-0"
              >
                <legend className="sr-only">
                  {group.files.length} copies of {title}
                </legend>
                <label className="flex cursor-pointer items-center gap-3 border-b border-[var(--sift-border)] px-4 py-2.5">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggleGroup(group.hash)}
                    className="shrink-0 accent-[var(--sift-accent)]"
                  />
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium" title={title}>
                    {title}{' '}
                    <span className="text-[12.5px] font-normal text-[var(--sift-text-muted)]">
                      · {group.files.length} copies, {formatBytes(group.sizeBytes)} each
                    </span>
                  </span>
                  <span
                    className={
                      'shrink-0 text-[12.5px] tabular-nums ' +
                      (on ? '' : 'text-[var(--sift-text-muted)]')
                    }
                  >
                    {on
                      ? `${formatBytes(group.sizeBytes * (group.files.length - 1))} to clear`
                      : 'Skipped'}
                  </span>
                </label>
                <ul className="divide-y divide-[var(--sift-border)]">
                  {group.files.map((f) => {
                    const isKeeper = f === keeper
                    const { dir, name } = splitPath(f)
                    return (
                      <li
                        key={f}
                        className={
                          'flex items-center gap-3 py-2 pl-10 pr-4 ' +
                          (isKeeper ? 'bg-[var(--sift-accent-soft)]' : '')
                        }
                      >
                        <label
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3"
                          title={f}
                        >
                          <input
                            type="radio"
                            name={`keep-${group.hash}`}
                            checked={isKeeper}
                            onChange={() => setKeepers((prev) => ({ ...prev, [group.hash]: f }))}
                            aria-label={`Keep ${f}`}
                            className="shrink-0 accent-[var(--sift-accent)]"
                          />
                          <span className="min-w-0 truncate text-[13px]">
                            {/* A copy can have another name; show it, since the header names only one. */}
                            {name === title ? dir : `${name} · ${dir}`}
                          </span>
                        </label>
                        <span
                          className={
                            'shrink-0 text-[11.5px] ' +
                            (isKeeper
                              ? 'text-[var(--sift-accent)]'
                              : 'text-[var(--sift-text-muted)]')
                          }
                        >
                          {isKeeper
                            ? chosen
                              ? 'Keep · you chose this'
                              : ruled
                                ? `Keep · in ${keepFolder}`
                                : 'Keep · oldest'
                            : on
                              ? `Moves to ${bin}`
                              : 'Stays'}
                        </span>
                        <button
                          onClick={() => window.api.revealInFinder(f)}
                          aria-label={`Reveal ${f}`}
                          className="shrink-0 text-[11.5px] text-[var(--sift-text-muted)] hover:text-[var(--sift-text)]"
                        >
                          Reveal
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </fieldset>
            )
          })}
        </div>

        {duplicates && duplicates.groups.length === 0 && (
          <p className="text-[13px] text-[var(--sift-text-muted)]">
            {duplicates.permissionDenied
              ? 'No exact duplicates found in the folders Sift could read.'
              : 'No exact duplicates found.'}
          </p>
        )}
      </div>

      {toMove.length > 0 && (
        <div
          role="region"
          aria-label="Copies to clear"
          className="sticky bottom-0 -mx-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--sift-border)] bg-[var(--sift-surface)]/95 px-8 py-3 backdrop-blur"
        >
          <div className="tabular-nums">
            <p className="text-[13px] font-semibold">
              {toMove.length} copies · {formatBytes(moveBytes)} to clear
            </p>
            <p className="text-[12px] text-[var(--sift-text-muted)]">
              Keeps 1 of each in {included.length} group(s). Recoverable until you empty the {bin}.
            </p>
          </div>
          <button
            onClick={() => trashPaths(toMove)}
            className="rounded-lg bg-[var(--sift-review)] px-4 py-2 text-[12.5px] font-medium text-black"
          >
            Move {toMove.length} to {bin}…
          </button>
        </div>
      )}
    </div>
  )
}
