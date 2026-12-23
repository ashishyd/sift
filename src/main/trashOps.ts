import { dialog, shell } from 'electron'
import { promises as fs } from 'fs'
import { homedir } from 'os'
import { join } from 'path'
import { run } from './exec'
import { platform } from './platform'
import { emptyRecycleBin, recycleBinBytes } from './winScan'
import { trashName } from '../shared/platform'
import type { TrashResult } from '../shared/types'

/** Moves paths to the macOS Trash (Finder-recoverable) — never a permanent delete. */
export async function moveToTrash(paths: string[]): Promise<TrashResult> {
  const succeeded: string[] = []
  const failed: Array<{ path: string; error: string }> = []
  let freedBytes = 0

  for (const p of paths) {
    try {
      const size = await sizeOf(p)
      await shell.trashItem(p)
      succeeded.push(p)
      freedBytes += size
    } catch (err) {
      failed.push({ path: p, error: err instanceof Error ? err.message : String(err) })
    }
  }

  return { succeeded, failed, freedBytes }
}

async function confirmEmpty(bytes: number): Promise<void> {
  const bin = trashName(platform)
  const gb = bytes / 1024 ** 3
  const amount = gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.ceil(gb * 1024)} MB`
  const size = bytes > 0 ? `This frees about ${amount} and ` : 'This '
  const { response } = await dialog.showMessageBox({
    type: 'warning',
    buttons: [`Empty ${bin}`, 'Cancel'],
    defaultId: 1,
    cancelId: 1,
    title: `Empty ${bin}?`,
    message: `Permanently delete everything in ${bin}?`,
    detail: `${size}cannot be undone.`
  })
  if (response !== 0) throw new Error('Cancelled')
}

/** Permanently empties the Trash, after a native confirmation. */
export async function emptyTrash(): Promise<{ freedBytes: number }> {
  if (platform === 'win') {
    const freedBytes = await recycleBinBytes()
    await confirmEmpty(freedBytes)
    const { stderr, code } = await emptyRecycleBin()
    if (code !== 0) throw new Error(stderr.trim() || 'Could not empty the Recycle Bin')
    return { freedBytes }
  }
  const trashPath = join(homedir(), '.Trash')
  let freedBytes = 0
  try {
    freedBytes = await sizeOf(trashPath)
  } catch {
    freedBytes = 0
  }

  await confirmEmpty(freedBytes)

  const { stderr } = await run('osascript', ['-e', 'tell application "Finder" to empty trash'])
  if (stderr && /error/i.test(stderr)) {
    throw new Error(stderr.trim() || 'Could not empty Trash')
  }

  return { freedBytes }
}

/** Shows the Trash in Finder (or the Recycle Bin in Explorer), where items can be put back. */
export async function openTrash(): Promise<void> {
  if (platform === 'win') {
    // explorer.exe exits with 1 even when the window opens, so the code says nothing.
    await run('explorer.exe', ['shell:RecycleBinFolder'])
    return
  }
  const error = await shell.openPath(join(homedir(), '.Trash'))
  if (error) throw new Error(error)
}

async function sizeOf(p: string): Promise<number> {
  try {
    // lstat: a symlink is trashed as a link, and following it can loop between linked packages.
    const st = await fs.lstat(p)
    // A sparse disk image reports far more than it takes up, so cap at the blocks it really uses.
    if (!st.isDirectory()) return Math.min(st.size, st.blocks ? st.blocks * 512 : st.size)
    let total = 0
    const entries = await fs.readdir(p, { withFileTypes: true })
    for (const entry of entries) {
      total += await sizeOf(`${p}/${entry.name}`)
    }
    return total
  } catch {
    return 0
  }
}
