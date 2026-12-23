import { app } from 'electron'
import { platform } from './platform'
import type { OpenAtLogin } from '../shared/types'

/** A development build would register the Electron binary itself, so it is left alone. */
function supported(): boolean {
  return app.isPackaged && platform === 'mac'
}

export function getOpenAtLogin(): OpenAtLogin {
  if (!supported()) return null
  const { openAtLogin, status } = app.getLoginItemSettings()
  if (status === 'requires-approval') return 'needs-approval'
  return openAtLogin ? 'on' : 'off'
}

export function setOpenAtLogin(enabled: boolean): OpenAtLogin {
  if (!supported()) return null
  app.setLoginItemSettings({ openAtLogin: enabled })
  return getOpenAtLogin()
}

/** True when macOS started Sift at login: stay in the menu bar, open no window. */
export function wasOpenedAtLogin(): boolean {
  return supported() && app.getLoginItemSettings().wasOpenedAtLogin
}
