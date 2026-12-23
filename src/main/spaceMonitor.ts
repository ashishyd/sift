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
let onSnoozeChange: () => void = () => {}

const SNOOZE_MS = 24 * 60 * 60 * 1000

async function loadState(): Promise<AlertState> {
  state ??= { ...INITIAL_ALERT_STATE, ...(await loadAlertState()) }
  return state
}

export function isSnoozed(): boolean {
  return (state?.snoozedUntil ?? 0) > Date.now()
}

/** Menu-bar item: snooze for a day, or resume if already snoozed. */
export async function toggleSnooze(): Promise<void> {
  const current = await loadState()
  state = { ...current, snoozedUntil: isSnoozed() ? null : Date.now() + SNOOZE_MS }
  await saveAlertState(state)
  onSnoozeChange()
}

export function watchSnooze(cb: () => void): void {
  onSnoozeChange = cb
  // Restores the menu label after a restart.
  void loadState().then(cb)
}

async function maybeAlert(free: number, prefs: ScanPreferences): Promise<void> {
  const [summary, history] = await Promise.all([getLastScanSummary(), getScanHistory()])
  // Read after the awaits, so a snooze clicked meanwhile is not overwritten.
  const current = await loadState()
  const { alert, next } = decideAlert({
    free,
    thresholdGb: prefs.lowSpaceThresholdGb,
    dropGb: prefs.autoScanDropGb,
    summary,
    history,
    state: current,
    now: Date.now()
  })
  const changed = JSON.stringify(next) !== JSON.stringify(current)
  const snoozeEnded = current.snoozedUntil !== null && next.snoozedUntil === null
  state = next
  if (changed) await saveAlertState(next)
  if (snoozeEnded) onSnoozeChange()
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
