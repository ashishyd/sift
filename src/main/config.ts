import { app, safeStorage } from 'electron'
import { randomUUID } from 'crypto'
import { promises as fs } from 'fs'
import { join } from 'path'
import { computeReclaimableBytes, withoutPaths, withTrashGrown } from '../shared/reclaimable'
import { normalizeScanPreferences } from '../shared/preferences'
import { appendSnapshot, snapshotOf } from '../shared/growth'
import type { ClearHistoryEntry, ScanPreferences, ScanSnapshot, ScanSummary } from '../shared/types'

const MAX_HISTORY_ENTRIES = 100

function configPath(): string {
  return join(app.getPath('userData'), 'config.json')
}

interface StoredConfig {
  encryptedApiKey?: string // base64
  ignoredPaths?: string[]
  clearHistory?: ClearHistoryEntry[]
  scanPreferences?: Partial<ScanPreferences>
}

async function readConfig(): Promise<StoredConfig> {
  let raw: string
  try {
    raw = await fs.readFile(configPath(), 'utf-8')
  } catch (err) {
    // Any other read error must not look like an empty config: the next write would wipe it.
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return {}
    throw err
  }
  try {
    return JSON.parse(raw)
  } catch {
    await fs.writeFile(`${configPath()}.corrupt`, raw, 'utf-8')
    return {}
  }
}

async function writeConfig(cfg: StoredConfig): Promise<void> {
  await fs.mkdir(app.getPath('userData'), { recursive: true })
  // Write then rename, so a crash mid-write cannot leave half a file.
  const tmp = `${configPath()}.${randomUUID()}.tmp`
  await fs.writeFile(tmp, JSON.stringify(cfg), 'utf-8')
  await fs.rename(tmp, configPath())
}

async function patchConfig(patch: Partial<StoredConfig>): Promise<void> {
  const cfg = await readConfig()
  await writeConfig({ ...cfg, ...patch })
}

export async function getApiKey(): Promise<string | null> {
  const envKey = process.env.ANTHROPIC_API_KEY
  if (envKey) return envKey

  const cfg = await readConfig()
  if (!cfg.encryptedApiKey) return null
  if (!safeStorage.isEncryptionAvailable()) return null
  try {
    return safeStorage.decryptString(Buffer.from(cfg.encryptedApiKey, 'base64'))
  } catch {
    return null
  }
}

export async function setApiKey(key: string): Promise<void> {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Secure storage is unavailable on this system.')
  }
  const encrypted = safeStorage.encryptString(key)
  await patchConfig({ encryptedApiKey: encrypted.toString('base64') })
}

export async function clearApiKey(): Promise<void> {
  await patchConfig({ encryptedApiKey: undefined })
}

export async function hasApiKey(): Promise<boolean> {
  return (await getApiKey()) !== null
}

export async function getIgnoredPaths(): Promise<string[]> {
  const cfg = await readConfig()
  return cfg.ignoredPaths ?? []
}

export async function ignorePaths(paths: string[]): Promise<string[]> {
  const current = new Set(await getIgnoredPaths())
  paths.forEach((p) => current.add(p))
  const next = Array.from(current)
  await patchConfig({ ignoredPaths: next })
  return next
}

export async function unignorePath(path: string): Promise<string[]> {
  const current = (await getIgnoredPaths()).filter((p) => p !== path)
  await patchConfig({ ignoredPaths: current })
  return current
}

export async function getClearHistory(): Promise<ClearHistoryEntry[]> {
  const cfg = await readConfig()
  return cfg.clearHistory ?? []
}

export async function appendClearHistory(entry: ClearHistoryEntry): Promise<void> {
  const history = await getClearHistory()
  const next = [entry, ...history].slice(0, MAX_HISTORY_ENTRIES)
  await patchConfig({ clearHistory: next })
}

export async function getScanPreferences(): Promise<ScanPreferences> {
  const cfg = await readConfig()
  return normalizeScanPreferences(cfg.scanPreferences)
}

export async function setScanPreferences(
  prefs: Partial<ScanPreferences>
): Promise<ScanPreferences> {
  const current = await getScanPreferences()
  const next = normalizeScanPreferences({ ...current, ...prefs })
  await patchConfig({ scanPreferences: next })
  return next
}

function lastScanPath(): string {
  return join(app.getPath('userData'), 'last-scan.json')
}

export async function saveLastScan(summary: ScanSummary): Promise<void> {
  try {
    await fs.mkdir(app.getPath('userData'), { recursive: true })
    await fs.writeFile(lastScanPath(), JSON.stringify(summary), 'utf-8')
  } catch {
    // cache is best-effort
  }
}

export async function loadLastScan(): Promise<ScanSummary | null> {
  try {
    const scan = JSON.parse(await fs.readFile(lastScanPath(), 'utf-8')) as ScanSummary
    // Recomputed so a scan cached by an older version uses today's definition of the total.
    return { ...scan, reclaimableBytes: computeReclaimableBytes(scan.categories) }
  } catch {
    return null
  }
}

function alertStatePath(): string {
  return join(app.getPath('userData'), 'alert-state.json')
}

/** Its own file, so config.json keeps its shape. Unreadable or damaged counts as "no state". */
export async function loadAlertState(): Promise<object | null> {
  try {
    return JSON.parse(await fs.readFile(alertStatePath(), 'utf-8'))
  } catch {
    return null
  }
}

export async function saveAlertState(state: object): Promise<void> {
  await fs.mkdir(app.getPath('userData'), { recursive: true })
  await fs.writeFile(alertStatePath(), JSON.stringify(state), 'utf-8')
}

function scanHistoryPath(): string {
  return join(app.getPath('userData'), 'scan-history.json')
}

export async function getScanHistory(): Promise<ScanSnapshot[]> {
  try {
    const list = JSON.parse(await fs.readFile(scanHistoryPath(), 'utf-8'))
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

/** Call once per completed full scan, not after trash prunes. Best-effort like the scan cache. */
export async function appendScanSnapshot(summary: ScanSummary): Promise<void> {
  try {
    const next = appendSnapshot(await getScanHistory(), snapshotOf(summary))
    await fs.mkdir(app.getPath('userData'), { recursive: true })
    await fs.writeFile(scanHistoryPath(), JSON.stringify(next), 'utf-8')
  } catch {
    // history is best-effort
  }
}

/** Drops removed paths from the cached scan so a relaunch doesn't show items that are gone. */
export async function pruneLastScan(removed: string[], movedBytes: number): Promise<void> {
  const summary = await loadLastScan()
  if (!summary) return
  const gone = new Set(removed)
  const categories = withTrashGrown(
    summary.categories.map((c) => withoutPaths(c, gone)),
    movedBytes,
    removed.length
  )
  await saveLastScan({
    ...summary,
    categories,
    reclaimableBytes: computeReclaimableBytes(categories)
  })
}
