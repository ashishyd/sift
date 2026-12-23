import { describe, expect, it, vi } from 'vitest'

const app = vi.hoisted(() => ({
  isPackaged: true,
  getLoginItemSettings: vi.fn(),
  setLoginItemSettings: vi.fn()
}))
vi.mock('electron', () => ({ app }))
vi.mock('./platform', () => ({ platform: 'mac' }))

import { getOpenAtLogin, setOpenAtLogin, wasOpenedAtLogin } from './loginItem'

describe('login item', () => {
  it('registers and reports the state macOS gives back', () => {
    app.getLoginItemSettings.mockReturnValue({ openAtLogin: false, status: 'requires-approval' })
    expect(setOpenAtLogin(true)).toBe('needs-approval')
    expect(app.setLoginItemSettings).toHaveBeenCalledWith({ openAtLogin: true })
  })

  it('knows a login launch', () => {
    app.getLoginItemSettings.mockReturnValue({ wasOpenedAtLogin: true })
    expect(wasOpenedAtLogin()).toBe(true)
  })

  it('does nothing in a development build, which would register Electron itself', () => {
    app.isPackaged = false
    app.setLoginItemSettings.mockClear()
    expect(setOpenAtLogin(true)).toBeNull()
    expect(getOpenAtLogin()).toBeNull()
    expect(wasOpenedAtLogin()).toBe(false)
    expect(app.setLoginItemSettings).not.toHaveBeenCalled()
  })
})
