import { Notification, type BrowserWindow } from 'electron'
import { listRootVolume } from './scanner'
import { getScanHistory, getScanPreferences, loadAlertState, saveAlertState } from './config'
import { decideAlert, INITIAL_ALERT_STATE, type AlertState } from './alerts'
import { getLastScanSummary } from './tray'
import { requestAutoScan } from './autoScan'
import type { ScanPreferences } from '../shared/types'

/** Poll quickly while someone can see the window; a closed window only needs drop detection. */
const POLL_VISIBLE_MS = 60 * 1000
const POLL_HIDDEN_MS = 5 * 60 * 1000

let state: AlertState | null = null
let timer: ReturnType<typeof setTimeout> | null = null
let polling = false
let getWindow: () => BrowserWindow | null = () => null
let peekWindow: () => BrowserWindow | null = () => null

async function maybeAlert(free: number, prefs: ScanPreferences): Promise<void> {
  state ??= { ...INITIAL_ALERT_STATE, ...(await loadAlertState()) }
  const [summary, history] = await Promise.all([getLastScanSummary(), getScanHistory()])
  const { alert, next } = decideAlert({
    free,
    thresholdGb: prefs.lowSpaceThresholdGb,
    dropGb: prefs.autoScanDropGb,
    summary,
    history,
    state,
    now: Date.now()
  })
  const changed = JSON.stringify(next) !== JSON.stringify(state)
  state = next
  if (changed) await saveAlertState(next)
  if (!alert) return

  const n = new Notification({ title: alert.title, body: alert.body })
  n.on('click', () => {
    const win = getWindow()
    if (!win) return
    win.show()
    win.focus()
    // A window recreated from the background is still loading; the renderer isn't listening yet.
    const send = (): void => win.webContents.send('sift:navigate', 'dashboard')
    if (win.webContents.isLoading()) win.webContents.once('did-finish-load', send)
    else send()
  })
  // Show now with the cached figure; the rescan below takes minutes.
  n.show()
  if (alert.urgent) void requestAutoScan('low-space', free)
}

export async function checkSpaceNow(): Promise<void> {
  const { free } = await listRootVolume()
  if (free <= 0) return

  const prefs = await getScanPreferences()
  if (prefs.lowSpaceAlertsEnabled && Notification.isSupported()) await maybeAlert(free, prefs)
  void requestAutoScan('space-drop', free)
}

/** `windowGetter` may create the window (notification click); `peek` must not. */
export function startSpaceMonitor(
  windowGetter: () => BrowserWindow | null,
  peek: () => BrowserWindow | null
): void {
  getWindow = windowGetter
  peekWindow = peek
  if (timer) clearTimeout(timer)
  const tick = (): void => {
    // a slow df must not stack up behind the next tick
    if (!polling) {
      polling = true
      checkSpaceNow()
        .catch(() => {
          // best-effort; a failed df must never disturb the app
        })
        .finally(() => {
          polling = false
        })
    }
    const win = peekWindow()
    const visible = !!win && !win.isDestroyed() && win.isVisible()
    timer = setTimeout(tick, visible ? POLL_VISIBLE_MS : POLL_HIDDEN_MS)
  }
  tick()
}
