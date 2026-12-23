import { mkdirSync, mkdtempSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({
  shell: { trashItem: vi.fn() },
  dialog: { showMessageBox: vi.fn() }
}))
const exec = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('electron', () => electron)
vi.mock('./exec', () => exec)
vi.mock('./platform', () => ({ platform: 'mac' }))

import { emptyTrash, moveToTrash } from './trashOps'

const root = mkdtempSync(join(tmpdir(), 'sift-trash-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
beforeEach(() => vi.clearAllMocks())

describe('moveToTrash size', () => {
  it('does not follow symlinks, so linked packages neither loop nor inflate', async () => {
    for (const n of [0, 1, 2]) {
      mkdirSync(join(root, `pkg${n}`, 'node_modules'), { recursive: true })
      writeFileSync(join(root, `pkg${n}`, 'f'), 'x'.repeat(1000))
    }
    for (const [a, b] of [
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 2],
      [2, 0],
      [2, 1]
    ]) {
      symlinkSync(`../../pkg${b}`, join(root, `pkg${a}`, 'node_modules', `pkg${b}`))
    }
    const { freedBytes } = await moveToTrash([join(root, 'pkg0')])
    expect(freedBytes).toBeGreaterThanOrEqual(1000)
    expect(freedBytes).toBeLessThan(1200)
  })

  it('counts a sparse disk image by the space it uses, not its nominal size', async () => {
    const image = join(root, 'Docker.raw')
    writeFileSync(image, 'x')
    truncateSync(image, 1024 ** 3)
    const { freedBytes } = await moveToTrash([image])
    expect(freedBytes).toBeLessThan(100 * 1024 ** 2)
  })
})

describe('emptyTrash', () => {
  it('asks in main with Cancel as the default, and does nothing on Cancel', async () => {
    electron.dialog.showMessageBox.mockResolvedValue({ response: 1 })
    await expect(emptyTrash()).rejects.toThrow('Cancelled')
    expect(electron.dialog.showMessageBox).toHaveBeenCalledWith(
      expect.objectContaining({ defaultId: 1, cancelId: 1 })
    )
    expect(exec.run).not.toHaveBeenCalled()
  })

  it('empties after confirmation', async () => {
    electron.dialog.showMessageBox.mockResolvedValue({ response: 0 })
    exec.run.mockResolvedValue({ stdout: '', stderr: '', code: 0 })
    await emptyTrash()
    expect(exec.run).toHaveBeenCalledWith('osascript', expect.any(Array))
  })
})
