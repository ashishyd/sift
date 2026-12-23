import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it, vi } from 'vitest'

const dir = vi.hoisted(() => ({ path: '' }))
vi.mock('electron', () => ({ app: { getPath: () => dir.path }, safeStorage: {} }))

import { getIgnoredPaths, ignorePaths, loadAlertState, saveAlertState } from './config'

dir.path = mkdtempSync(join(tmpdir(), 'sift-config-'))
afterAll(() => rmSync(dir.path, { recursive: true, force: true }))

describe('a damaged config.json', () => {
  it('is kept aside before anything new is written', async () => {
    const damaged = '{"encryptedApiKey":"abc","ignoredPa'
    writeFileSync(join(dir.path, 'config.json'), damaged)
    expect(await ignorePaths(['/x'])).toEqual(['/x'])
    expect(readFileSync(join(dir.path, 'config.json.corrupt'), 'utf-8')).toBe(damaged)
    expect(await getIgnoredPaths()).toEqual(['/x'])
    expect(readdirSync(dir.path).filter((f) => f.endsWith('.tmp'))).toEqual([])
  })
})

describe('alert state', () => {
  it('survives a restart, and a damaged file is ignored', async () => {
    expect(await loadAlertState()).toBeNull()
    await saveAlertState({ armed: false })
    expect(await loadAlertState()).toEqual({ armed: false })
    writeFileSync(join(dir.path, 'alert-state.json'), '{')
    expect(await loadAlertState()).toBeNull()
  })
})
