import { create } from 'zustand'
import {
  computeReclaimableBytes,
  withFreeBytes,
  withoutPaths,
  withTrashGrown
} from '@shared/reclaimable'
import type {
  AccessCheck,
  AiAppsReport,
  OpenAtLogin,
  AiSuggestion,
  ClearHistoryEntry,
  DuplicatesResult,
  FolderListing,
  HiddenSpaceReport,
  RiskLevel,
  ScanPreferences,
  ScanSnapshot,
  ScanSummary
} from '@shared/types'
import { formatBytes } from './lib/format'
import type { ScanProgressPayload, StepResult } from '@shared/scanProgress'
import { bin } from './lib/platform'
import { knownSizes, movedRows, stillListed, sumSizes, type MovedRow } from './lib/selection'

export type View = 'dashboard' | 'duplicates' | 'explore' | 'ai-apps' | 'hidden' | 'review'

type ScanProgress = ScanProgressPayload

interface SiftState {
  /** The last move to the Trash, shown on the Overview until the Trash is emptied or a new scan lands. */
  lastMove: { count: number; bytes: number; rows: MovedRow[] } | null
  dismissLastMove: () => void
  openTrash: () => Promise<void>
  /** The category Explore describes in its side panel. */
  exploreCategory: string | null
  setExploreCategory: (id: string | null) => void
  openInExplore: (id: string) => void
  summary: ScanSummary | null
  isScanning: boolean
  /** A scan Sift started on its own (launch, wake, focus, free-space drop); the UI keeps showing the summary. */
  autoScanning: boolean
  /** A finished automatic scan held back while items are selected, so rows don't jump under the user. */
  pendingSummary: ScanSummary | null
  progress: ScanProgress | null
  scanLog: StepResult[]
  selected: Set<string>
  aiSuggestion: AiSuggestion | null
  isLoadingAi: boolean
  duplicates: DuplicatesResult | null
  isScanningDuplicates: boolean
  hasApiKey: boolean
  hasClaudeCli: boolean
  settingsOpen: boolean
  paletteOpen: boolean
  activeView: View
  toast: string | null
  permissions: AccessCheck[] | null
  isCheckingPermissions: boolean
  ignoredPaths: string[] | null
  clearHistory: ClearHistoryEntry[] | null
  scanHistory: ScanSnapshot[] | null
  aiChat: Array<{ question: string; answer: string }>
  isAskingAi: boolean
  scanPreferences: ScanPreferences | null
  categoryDefs: Array<{ id: string; label: string; risk: RiskLevel }> | null
  folderCache: Record<string, FolderListing>
  aiApps: AiAppsReport | null
  isScanningAiApps: boolean
  hiddenSpace: HiddenSpaceReport | null
  isScanningHiddenSpace: boolean

  runAiAppsScan: () => Promise<void>
  runHiddenSpaceScan: () => Promise<void>
  quitApp: (name: string) => Promise<void>
  deleteSnapshots: (dates: string[]) => Promise<void>
  deleteSimulatorRuntime: (id: string, name: string) => Promise<void>
  deleteSimulatorDevice: (id: string, name: string) => Promise<void>

  setHasApiKey: (v: boolean) => void
  setHasClaudeCli: (v: boolean) => void
  setSettingsOpen: (v: boolean) => void
  setPaletteOpen: (v: boolean) => void
  setActiveView: (v: View) => void
  toggleSelected: (path: string) => void
  clearSelected: () => void
  selectAllInCategory: (paths: string[]) => void
  runScan: () => Promise<void>
  cancelScan: () => Promise<void>
  onAutoScanProgress: (p: ScanProgress) => void
  onAutoScanState: (running: boolean) => void
  onAutoScanUpdated: (summary: ScanSummary) => void
  applyPendingSummary: () => void
  runDuplicateScan: () => Promise<void>
  runAiSuggestion: () => Promise<void>
  trashSelected: () => Promise<void>
  trashPaths: (paths: string[], opts?: { skipConfirm?: boolean }) => Promise<void>
  emptyTrash: () => Promise<void>
  showToast: (msg: string, offerEmptyTrash?: boolean) => void
  toastOffersEmptyTrash: boolean
  refreshPermissions: () => Promise<void>
  openAtLogin: OpenAtLogin
  loadOpenAtLogin: () => Promise<void>
  setOpenAtLogin: (enabled: boolean) => Promise<void>
  openPrivacySettings: (pane: 'files' | 'full-disk-access') => Promise<void>
  ignoreItems: (paths: string[]) => Promise<void>
  unignorePath: (path: string) => Promise<void>
  refreshIgnoredPaths: () => Promise<void>
  refreshClearHistory: () => Promise<void>
  refreshScanHistory: () => Promise<void>
  askAi: (question: string) => Promise<void>
  loadCachedSummary: () => Promise<void>
  loadAiBrief: () => Promise<string>
  loadScanPreferences: () => Promise<void>
  saveScanPreferences: (prefs: Partial<ScanPreferences>) => Promise<void>
  loadCategoryDefs: () => Promise<void>
  loadFolder: (path: string) => Promise<FolderListing | null>
}

function pruneDuplicates(
  duplicates: DuplicatesResult | null,
  trashed: Set<string>
): DuplicatesResult | null {
  if (!duplicates) return null
  const groups = duplicates.groups
    .map((g) => ({ ...g, files: g.files.filter((f) => !trashed.has(f)) }))
    .filter((g) => g.files.length > 1)
  return {
    ...duplicates,
    groups,
    reclaimableBytes: groups.reduce((s, g) => s + g.sizeBytes * (g.files.length - 1), 0)
  }
}

/** AI features are shown only when Claude can actually be reached: a saved key or the local CLI. */
export const selectHasAi = (s: SiftState): boolean => s.hasApiKey || s.hasClaudeCli

export const useSiftStore = create<SiftState>((set, get) => ({
  summary: null,
  isScanning: false,
  autoScanning: false,
  pendingSummary: null,
  progress: null,
  scanLog: [],
  selected: new Set(),
  aiSuggestion: null,
  isLoadingAi: false,
  duplicates: null,
  isScanningDuplicates: false,
  hasApiKey: false,
  hasClaudeCli: false,
  settingsOpen: false,
  paletteOpen: false,
  activeView: 'dashboard',
  lastMove: null,
  exploreCategory: null,
  toast: null,
  permissions: null,
  isCheckingPermissions: false,
  ignoredPaths: null,
  clearHistory: null,
  scanHistory: null,
  aiChat: [],
  isAskingAi: false,
  scanPreferences: null,
  categoryDefs: null,
  folderCache: {},
  aiApps: null,
  isScanningAiApps: false,
  hiddenSpace: null,
  isScanningHiddenSpace: false,

  runAiAppsScan: async (): Promise<void> => {
    set({ isScanningAiApps: true })
    try {
      set({ aiApps: await window.api.scanAiApps(), isScanningAiApps: false })
    } catch (err) {
      set({ isScanningAiApps: false })
      get().showToast(err instanceof Error ? err.message : 'AI app scan failed')
    }
  },

  runHiddenSpaceScan: async (): Promise<void> => {
    set({ isScanningHiddenSpace: true })
    try {
      set({ hiddenSpace: await window.api.scanHiddenSpace(), isScanningHiddenSpace: false })
    } catch (err) {
      set({ isScanningHiddenSpace: false })
      get().showToast(err instanceof Error ? err.message : 'Scan failed')
    }
  },

  quitApp: async (name): Promise<void> => {
    try {
      await window.api.quitApp(name)
      get().showToast(`${name} quit`)
      // Give the OS a moment to release the app's files before re-measuring.
      await new Promise((r) => setTimeout(r, 1500))
      await Promise.all([get().runHiddenSpaceScan(), get().runAiAppsScan()])
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not quit app'
      if (!/cancel/i.test(msg)) get().showToast(msg)
    }
  },

  deleteSimulatorRuntime: async (id, name): Promise<void> => {
    try {
      await window.api.deleteSimulatorRuntime(id, name)
      get().showToast(`Deleted ${name} runtime`)
      await get().runHiddenSpaceScan()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not delete runtime'
      if (!/cancel/i.test(msg)) get().showToast(msg)
    }
  },

  deleteSimulatorDevice: async (id, name): Promise<void> => {
    try {
      await window.api.deleteSimulatorDevice(id, name)
      get().showToast(`Deleted ${name} simulator`)
      await get().runHiddenSpaceScan()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not delete simulator'
      if (!/cancel/i.test(msg)) get().showToast(msg)
    }
  },

  deleteSnapshots: async (dates): Promise<void> => {
    try {
      const n = await window.api.deleteSnapshots(dates)
      get().showToast(`Deleted ${n} snapshot(s)`)
      await get().runHiddenSpaceScan()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not delete snapshots'
      if (!/cancel/i.test(msg)) get().showToast(msg)
    }
  },

  setHasApiKey: (v): void => set({ hasApiKey: v }),
  setHasClaudeCli: (v): void => set({ hasClaudeCli: v }),
  setSettingsOpen: (v): void => set({ settingsOpen: v }),
  setPaletteOpen: (v): void => set({ paletteOpen: v }),
  setActiveView: (v): void => set({ activeView: v }),
  setExploreCategory: (id): void => set({ exploreCategory: id }),
  openInExplore: (id): void => set({ activeView: 'explore', exploreCategory: id }),
  dismissLastMove: (): void => set({ lastMove: null }),

  openTrash: async (): Promise<void> => {
    try {
      await window.api.openTrash()
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : `Could not open ${bin}`)
    }
  },

  toggleSelected: (path): void => {
    const next = new Set(get().selected)
    if (next.has(path)) next.delete(path)
    else next.add(path)
    set({ selected: next })
  },

  clearSelected: (): void => set({ selected: new Set() }),

  selectAllInCategory: (paths): void => {
    const next = new Set(get().selected)
    const allSelected = paths.every((p) => next.has(p))
    for (const p of paths) {
      if (allSelected) next.delete(p)
      else next.add(p)
    }
    set({ selected: next })
  },

  runScan: async (): Promise<void> => {
    set({
      isScanning: true,
      progress: null,
      scanLog: [],
      aiSuggestion: null,
      aiChat: [],
      pendingSummary: null
    })
    try {
      const summary = await window.api.scan((p) =>
        set((state) => ({
          progress: p,
          scanLog: p.last ? [...state.scanLog, p.last] : state.scanLog
        }))
      )
      set((state) => ({
        summary,
        isScanning: false,
        progress: null,
        lastMove: null,
        folderCache: {},
        selected: stillListed(state.selected, summary)
      }))
      get().refreshScanHistory()
    } catch (err) {
      set({ isScanning: false, progress: null })
      const message = err instanceof Error ? err.message : 'Scan failed'
      if (message === 'Scan cancelled' || (err instanceof Error && err.name === 'ScanCancelledError')) {
        get().showToast('Scan cancelled')
        return
      }
      get().showToast(message)
    }
  },

  onAutoScanProgress: (p): void => {
    // A scan this window started reports through runScan's own listener.
    if (get().isScanning) return
    set({ autoScanning: true, progress: p })
  },

  onAutoScanState: (running): void => {
    if (running) {
      if (!get().isScanning) set({ autoScanning: true })
      return
    }
    set(get().isScanning ? { autoScanning: false } : { autoScanning: false, progress: null })
  },

  onAutoScanUpdated: (summary): void => {
    // runScan is waiting for this same result and applies it itself.
    if (get().isScanning) return
    if (get().selected.size > 0) {
      set({ pendingSummary: summary })
      return
    }
    set({ summary, pendingSummary: null, lastMove: null })
    get().refreshScanHistory()
  },

  applyPendingSummary: (): void => {
    const { pendingSummary, selected } = get()
    if (!pendingSummary) return
    set({
      summary: pendingSummary,
      pendingSummary: null,
      lastMove: null,
      selected: stillListed(selected, pendingSummary)
    })
    get().refreshScanHistory()
  },

  cancelScan: async (): Promise<void> => {
    if (!get().isScanning) return
    await window.api.cancelScan()
  },

  runDuplicateScan: async (): Promise<void> => {
    set({ isScanningDuplicates: true })
    try {
      const duplicates = await window.api.findDuplicates()
      set({ duplicates, isScanningDuplicates: false })
    } catch (err) {
      set({ isScanningDuplicates: false })
      get().showToast(err instanceof Error ? err.message : 'Duplicate scan failed')
    }
  },

  runAiSuggestion: async (): Promise<void> => {
    const { summary } = get()
    if (!summary) return
    set({ isLoadingAi: true })
    try {
      const aiSuggestion = await window.api.getAiSuggestion(summary)
      set({ aiSuggestion, isLoadingAi: false })
    } catch (err) {
      set({ isLoadingAi: false })
      get().showToast(err instanceof Error ? err.message : 'AI suggestion failed')
    }
  },

  trashSelected: async (): Promise<void> => {
    const paths = Array.from(get().selected)
    await get().trashPaths(paths)
  },

  trashPaths: async (paths, opts): Promise<void> => {
    if (paths.length === 0) return
    const sizes = knownSizes(get())
    const totalSize = sumSizes(paths, sizes)
    if (!opts?.skipConfirm) {
      const confirmed = await window.api.confirmTrash(paths.length, formatBytes(totalSize))
      if (!confirmed) return
    }
    const result = await window.api.trash(paths)
    if (result.failed.length > 0) {
      const sample = result.failed
        .slice(0, 2)
        .map((f) => `${f.path.split('/').pop()}: ${f.error}`)
        .join(' · ')
      get().showToast(
        `Moved ${result.succeeded.length}, failed ${result.failed.length}${sample ? ` — ${sample}` : ''}`
      )
    } else {
      get().showToast(
        `Moved ${result.succeeded.length} item(s) to ${bin}. Space is freed when you empty it.`,
        // The Overview, where Review leads back to, keeps its own Empty button.
        !['dashboard', 'review'].includes(get().activeView)
      )
    }

    const trashedSet = new Set(result.succeeded)
    if (trashedSet.size > 0) {
      set((state) => ({
        lastMove: {
          count: trashedSet.size,
          bytes: result.freedBytes,
          rows: movedRows(result.succeeded, state.summary?.categories ?? [], sizes)
        }
      }))
    }
    set((state) => {
      const nextFolderCache = { ...state.folderCache }
      for (const [dir, listing] of Object.entries(nextFolderCache)) {
        nextFolderCache[dir] = {
          ...listing,
          entries: listing.entries.filter((e) => !trashedSet.has(e.path))
        }
      }

      if (!state.summary) {
        return {
          pendingSummary: null,
          duplicates: pruneDuplicates(state.duplicates, trashedSet),
          folderCache: nextFolderCache,
          selected: new Set([...state.selected].filter((p) => !trashedSet.has(p)))
        }
      }

      const categories = withTrashGrown(
        state.summary.categories.map((c) => withoutPaths(c, trashedSet)),
        result.freedBytes,
        trashedSet.size
      )
      const nextSelected = new Set(state.selected)
      trashedSet.forEach((p) => nextSelected.delete(p))
      return {
        summary: {
          ...state.summary,
          categories,
          reclaimableBytes: computeReclaimableBytes(categories)
        },
        selected: nextSelected,
        // a held scan predates this trash; applying it later would bring trashed items back
        pendingSummary: null,
        duplicates: pruneDuplicates(state.duplicates, trashedSet),
        folderCache: nextFolderCache
      }
    })
  },

  emptyTrash: async (): Promise<void> => {
    try {
      const result = await window.api.emptyTrash()
      set((state) => {
        if (!state.summary) return { lastMove: null }
        const categories = state.summary.categories.map((c) =>
          c.id === 'trash'
            ? { ...c, items: [], totalSizeBytes: 0, matchedItemCount: 0, missing: false }
            : c
        )
        return {
          lastMove: null,
          summary: withFreeBytes(
            {
              ...state.summary,
              categories,
              reclaimableBytes: computeReclaimableBytes(categories)
            },
            result.freeBytes
          )
        }
      })
      get().showToast(`Emptied ${bin} · freed ${formatBytes(result.freedBytes)}`)
      get().refreshClearHistory()
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Could not empty ${bin}`
      if (!/cancel/i.test(msg)) get().showToast(msg)
    }
  },

  toastOffersEmptyTrash: false,

  showToast: (msg, offerEmptyTrash = false): void => {
    set({ toast: msg, toastOffersEmptyTrash: offerEmptyTrash })
    setTimeout(
      () => {
        if (get().toast === msg) set({ toast: null })
      },
      // Longer when there is a button to reach.
      offerEmptyTrash ? 10_000 : 4500
    )
  },

  openAtLogin: null,

  loadOpenAtLogin: async (): Promise<void> => {
    try {
      set({ openAtLogin: await window.api.getOpenAtLogin() })
    } catch {
      set({ openAtLogin: null })
    }
  },

  setOpenAtLogin: async (enabled: boolean): Promise<void> => {
    try {
      set({ openAtLogin: await window.api.setOpenAtLogin(enabled) })
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Could not change the login setting')
    }
  },

  refreshPermissions: async (): Promise<void> => {
    set({ isCheckingPermissions: true })
    try {
      const permissions = await window.api.checkPermissions()
      set({ permissions, isCheckingPermissions: false })
    } catch (err) {
      set({ isCheckingPermissions: false })
      get().showToast(err instanceof Error ? err.message : 'Could not check permissions')
    }
  },

  openPrivacySettings: async (pane): Promise<void> => {
    await window.api.openPrivacySettings(pane)
  },

  ignoreItems: async (paths): Promise<void> => {
    if (paths.length === 0) return
    const ignoredPaths = await window.api.ignorePaths(paths)
    const ignoredSet = new Set(paths)
    set((state) => {
      if (!state.summary) return { ignoredPaths }
      const categories = state.summary.categories.map((c) => withoutPaths(c, ignoredSet))
      const nextSelected = new Set(state.selected)
      ignoredSet.forEach((p) => nextSelected.delete(p))
      return {
        ignoredPaths,
        summary: {
          ...state.summary,
          categories,
          reclaimableBytes: computeReclaimableBytes(categories)
        },
        selected: nextSelected
      }
    })
    get().showToast(
      paths.length === 1
        ? 'Item ignored — won’t resurface on rescan'
        : `${paths.length} items ignored`
    )
  },

  unignorePath: async (path): Promise<void> => {
    const ignoredPaths = await window.api.unignorePath(path)
    set({ ignoredPaths })
  },

  refreshIgnoredPaths: async (): Promise<void> => {
    const ignoredPaths = await window.api.getIgnoredPaths()
    set({ ignoredPaths })
  },

  refreshClearHistory: async (): Promise<void> => {
    const clearHistory = await window.api.getClearHistory()
    set({ clearHistory })
  },

  refreshScanHistory: async (): Promise<void> => {
    const scanHistory = await window.api.getScanHistory()
    set({ scanHistory })
  },

  askAi: async (question): Promise<void> => {
    const { summary } = get()
    if (!summary || !question.trim()) return
    set({ isAskingAi: true })
    try {
      const answer = await window.api.askAi(summary, question.trim())
      set((state) => ({
        aiChat: [...state.aiChat, { question: question.trim(), answer }],
        isAskingAi: false
      }))
    } catch (err) {
      set({ isAskingAi: false })
      get().showToast(err instanceof Error ? err.message : 'Could not ask Claude')
    }
  },

  loadAiBrief: async (): Promise<string> => {
    try {
      return await window.api.aiBrief()
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Could not load the Claude preview')
      return ''
    }
  },

  loadCachedSummary: async (): Promise<void> => {
    if (get().summary) return
    const cached = await window.api.getLastScanSummary()
    if (cached && !get().summary) set({ summary: cached })
    get().refreshScanHistory()
  },

  loadScanPreferences: async (): Promise<void> => {
    const scanPreferences = await window.api.getScanPreferences()
    set({ scanPreferences })
  },

  saveScanPreferences: async (prefs): Promise<void> => {
    const scanPreferences = await window.api.setScanPreferences(prefs)
    set({ scanPreferences })
    get().showToast('Scan settings saved — apply on next scan')
  },

  loadCategoryDefs: async (): Promise<void> => {
    if (get().categoryDefs) return
    const categoryDefs = await window.api.getCategoryDefs()
    set({ categoryDefs })
  },

  loadFolder: async (path): Promise<FolderListing | null> => {
    const cached = get().folderCache[path]
    if (cached) return cached
    try {
      const listing = await window.api.listFolder(path)
      set((state) => ({ folderCache: { ...state.folderCache, [path]: listing } }))
      return listing
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : 'Could not open folder')
      return null
    }
  }
}))
