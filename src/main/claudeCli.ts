import { execFile } from 'child_process'
import { promises as fs } from 'fs'
import { homedir, tmpdir } from 'os'
import { join } from 'path'
import { run, QUICK_TIMEOUT_MS } from './exec'
import { platform } from './platform'

const CLI_TIMEOUT_MS = 60_000

let cachedPath: string | null | undefined // undefined = not yet resolved this process

/**
 * `where claude` can list several shims (claude, claude.cmd, claude.exe). Only a real .exe is
 * safe to run: a .cmd needs a shell, and the prompt text would then be parsed by cmd.exe.
 */
export function pickWindowsClaudePath(whereOutput: string): string | null {
  const lines = whereOutput
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  return lines.find((l) => l.toLowerCase().endsWith('.exe')) ?? null
}

async function findClaudeCliPathWindows(): Promise<string | null> {
  const { stdout } = await run('where.exe', ['claude'])
  const found = pickWindowsClaudePath(stdout)
  if (found) return found
  // The native installer's default location, for when the GUI's PATH is missing it.
  const known = join(homedir(), '.local', 'bin', 'claude.exe')
  try {
    await fs.access(known)
    return known
  } catch {
    return null
  }
}

/**
 * GUI apps launched from the Dock/Finder get a minimal PATH that usually doesn't include
 * wherever `claude` was installed (~/.local/bin, nvm, homebrew, etc.) — so a plain PATH
 * lookup often fails even when the CLI is installed and logged in. Falling back to the
 * user's own login shell picks up whatever their profile does to extend PATH.
 */
async function findClaudeCliPath(): Promise<string | null> {
  if (cachedPath !== undefined) return cachedPath

  if (platform === 'win') {
    cachedPath = await findClaudeCliPathWindows()
    return cachedPath
  }

  try {
    const { stdout, code } = await run('which', ['claude'])
    const p = stdout.trim()
    if (code === 0 && p) {
      cachedPath = p
      return p
    }
  } catch {
    // fall through to shell lookup
  }

  const shell = process.env.SHELL || '/bin/zsh'
  try {
    const { stdout, code } = await run(shell, ['-ilc', 'command -v claude'], {
      timeout: QUICK_TIMEOUT_MS
    })
    const p = stdout.trim().split('\n').filter(Boolean).pop()
    if (code === 0 && p) {
      cachedPath = p
      return p
    }
  } catch {
    // fall through to "not found"
  }

  cachedPath = null
  return null
}

export async function hasClaudeCli(): Promise<boolean> {
  return (await findClaudeCliPath()) !== null
}

interface CliJsonResult {
  result?: string
  is_error?: boolean
}

/**
 * `--safe-mode` turns off hooks, plugins and CLAUDE.md but keeps the saved login, which `--bare`
 * does not. No tools: the prompt contains file names, which must never be able to make it act.
 */
export function claudeCliArgs(systemPrompt: string, userPrompt: string): string[] {
  return [
    '-p',
    userPrompt,
    '--safe-mode',
    '--strict-mcp-config',
    '--no-session-persistence',
    '--tools',
    '',
    '--output-format',
    'json',
    '--system-prompt',
    systemPrompt,
    '--model',
    'haiku'
  ]
}

/** Runs a single one-shot query against the user's local, already-authenticated Claude Code CLI — no Anthropic API key needed. */
export async function runClaudeCli(systemPrompt: string, userPrompt: string): Promise<string> {
  const cliPath = await findClaudeCliPath()
  if (!cliPath) {
    throw new Error('Claude CLI not found. Install Claude Code, or add an API key in Settings.')
  }

  const stdout = await new Promise<string>((resolvePromise, reject) => {
    execFile(
      cliPath,
      claudeCliArgs(systemPrompt, userPrompt),
      // Run from the temp folder so no project's files or settings are picked up.
      { maxBuffer: 1024 * 1024 * 16, timeout: CLI_TIMEOUT_MS, cwd: tmpdir() },
      (error, out, stderr) => {
        if (error && !out) {
          reject(new Error(stderr?.trim() || error.message))
          return
        }
        resolvePromise(out)
      }
    )
  })

  let parsed: CliJsonResult
  try {
    parsed = JSON.parse(stdout)
  } catch {
    throw new Error('Claude CLI returned unexpected output')
  }

  if (typeof parsed.result !== 'string') {
    throw new Error('Claude CLI returned no result')
  }
  if (parsed.is_error) {
    throw new Error(parsed.result || 'Claude CLI request failed')
  }

  return parsed.result
}
