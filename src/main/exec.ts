import { execFile } from 'child_process'

export interface ExecResult {
  stdout: string
  stderr: string
  /** null when the process couldn't be spawned at all. */
  code: number | null
  /** The time limit was hit and the command was killed: its output is incomplete. */
  timedOut: boolean
}

let timeouts = 0
/** Commands killed for taking too long since launch. A scan compares it per category. */
export function timeoutCount(): number {
  return timeouts
}

/** For read-only commands. Never give one to a command that changes things or waits on the user. */
export const READ_TIMEOUT_MS = 10 * 60 * 1000
export const QUICK_TIMEOUT_MS = 30 * 1000

/** Run a system binary with an argv array (no shell). Never rejects — permission-denied
 * subpaths are common (TCC) and callers need the partial stdout/stderr, not a thrown error. */
export function run(cmd: string, args: string[], opts: { maxBuffer?: number; timeout?: number } = {}): Promise<ExecResult> {
  return new Promise((resolvePromise) => {
    execFile(
      cmd,
      args,
      {
        maxBuffer: opts.maxBuffer ?? 1024 * 1024 * 32,
        timeout: opts.timeout,
        killSignal: 'SIGKILL'
      },
      (error, stdout, stderr) => {
        const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0
        const timedOut = !!opts.timeout && !!error?.killed
        if (timedOut) timeouts++
        resolvePromise({ stdout, stderr, code, timedOut })
      }
    )
  })
}

/** macOS TCC (privacy) denials surface as EPERM/EACCES text from `find`/`du` on stderr. */
export function isPermissionError(stderr: string): boolean {
  return /operation not permitted|permission denied/i.test(stderr)
}

export function isPermissionErrno(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException | undefined)?.code
  return code === 'EPERM' || code === 'EACCES'
}
