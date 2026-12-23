import { detectPlatform } from '../shared/platform'
import type { ScanProgressPayload } from '../shared/scanProgress'
import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  AccessCheck,
  AiAppsReport,
  AiSuggestion,
  ClearHistoryEntry,
  DuplicatesResult,
  FolderListing,
  HiddenSpaceReport,
  OpenAtLogin,
  RiskLevel,
  ScanPreferences,
  ScanSnapshot,
  ScanSummary,
  TrashResult
} from '../shared/types'

type PrivacyPane = 'files' | 'full-disk-access'

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: unknown, payload: T): void => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api = {
  platform: detectPlatform(process.platform),
  scan: (onProgress: (p: ScanProgressPayload) => void): Promise<ScanSummary> => {
    const listener = (_event: unknown, payload: ScanProgressPayload): void =>
      onProgress(payload)
    ipcRenderer.on('sift:scan-progress', listener)
    return ipcRenderer.invoke('sift:scan').finally(() => {
      ipcRenderer.removeListener('sift:scan-progress', listener)
    })
  },
  cancelScan: (): Promise<void> => ipcRenderer.invoke('sift:cancelScan'),
  listFolder: (path: string): Promise<FolderListing> => ipcRenderer.invoke('sift:listFolder', path),
  findDuplicates: (): Promise<DuplicatesResult> => ipcRenderer.invoke('sift:findDuplicates'),
  scanAiApps: (): Promise<AiAppsReport> => ipcRenderer.invoke('sift:scanAiApps'),
  scanHiddenSpace: (): Promise<HiddenSpaceReport> => ipcRenderer.invoke('sift:scanHiddenSpace'),
  quitApp: (name: string): Promise<void> => ipcRenderer.invoke('sift:quitApp', name),
  deleteSimulatorRuntime: (id: string, name: string): Promise<void> =>
    ipcRenderer.invoke('sift:deleteSimulatorRuntime', id, name),
  deleteSimulatorDevice: (id: string, name: string): Promise<void> =>
    ipcRenderer.invoke('sift:deleteSimulatorDevice', id, name),
  deleteSnapshots: (dates: string[]): Promise<number> => ipcRenderer.invoke('sift:deleteSnapshots', dates),
  trash: (paths: string[]): Promise<TrashResult> => ipcRenderer.invoke('sift:trash', paths),
  emptyTrash: (): Promise<{ freedBytes: number; freeBytes: number }> =>
    ipcRenderer.invoke('sift:emptyTrash'),
  openTrash: (): Promise<void> => ipcRenderer.invoke('sift:openTrash'),
  revealInFinder: (path: string): Promise<void> => ipcRenderer.invoke('sift:revealInFinder', path),
  getAiSuggestion: (summary: ScanSummary): Promise<AiSuggestion> =>
    ipcRenderer.invoke('sift:getAiSuggestion', summary),
  askAi: (summary: ScanSummary, question: string): Promise<string> =>
    ipcRenderer.invoke('sift:askAi', summary, question),
  hasApiKey: (): Promise<boolean> => ipcRenderer.invoke('sift:hasApiKey'),
  hasClaudeCli: (): Promise<boolean> => ipcRenderer.invoke('sift:hasClaudeCli'),
  aiBrief: (): Promise<string> => ipcRenderer.invoke('sift:aiBrief'),
  setApiKey: (key: string): Promise<void> => ipcRenderer.invoke('sift:setApiKey', key),
  clearApiKey: (): Promise<void> => ipcRenderer.invoke('sift:clearApiKey'),
  confirmTrash: (count: number, sizeLabel: string): Promise<boolean> =>
    ipcRenderer.invoke('sift:confirmTrash', count, sizeLabel),
  checkPermissions: (): Promise<AccessCheck[]> => ipcRenderer.invoke('sift:checkPermissions'),
  openPrivacySettings: (pane: PrivacyPane): Promise<void> =>
    ipcRenderer.invoke('sift:openPrivacySettings', pane),
  getLastScanSummary: (): Promise<ScanSummary | null> => ipcRenderer.invoke('sift:getLastScanSummary'),
  getIgnoredPaths: (): Promise<string[]> => ipcRenderer.invoke('sift:getIgnoredPaths'),
  ignorePaths: (paths: string[]): Promise<string[]> => ipcRenderer.invoke('sift:ignorePaths', paths),
  unignorePath: (path: string): Promise<string[]> => ipcRenderer.invoke('sift:unignorePath', path),
  getClearHistory: (): Promise<ClearHistoryEntry[]> => ipcRenderer.invoke('sift:getClearHistory'),
  getScanHistory: (): Promise<ScanSnapshot[]> => ipcRenderer.invoke('sift:getScanHistory'),
  getOpenAtLogin: (): Promise<OpenAtLogin> => ipcRenderer.invoke('sift:getOpenAtLogin'),
  setOpenAtLogin: (enabled: boolean): Promise<OpenAtLogin> =>
    ipcRenderer.invoke('sift:setOpenAtLogin', enabled),
  getScanPreferences: (): Promise<ScanPreferences> => ipcRenderer.invoke('sift:getScanPreferences'),
  setScanPreferences: (prefs: Partial<ScanPreferences>): Promise<ScanPreferences> =>
    ipcRenderer.invoke('sift:setScanPreferences', prefs),
  onNavigate: (cb: (view: string) => void): (() => void) => {
    const listener = (_event: unknown, view: string): void => cb(view)
    ipcRenderer.on('sift:navigate', listener)
    return () => ipcRenderer.removeListener('sift:navigate', listener)
  },
  onScanProgress: (cb: (p: ScanProgressPayload) => void): (() => void) =>
    subscribe('sift:scan-progress', cb),
  onScanState: (cb: (running: boolean) => void): (() => void) =>
    subscribe<{ running: boolean }>('sift:scan-state', (s) => cb(s.running)),
  onScanUpdated: (cb: (summary: ScanSummary) => void): (() => void) =>
    subscribe('sift:scan-updated', cb),
  getCategoryDefs: (): Promise<Array<{ id: string; label: string; risk: RiskLevel }>> =>
    ipcRenderer.invoke('sift:getCategoryDefs')
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}

export type SiftApi = typeof api
