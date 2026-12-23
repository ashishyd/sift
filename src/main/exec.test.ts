import { describe, expect, it } from 'vitest'
import { run, timeoutCount } from './exec'

describe('run with a timeout', () => {
  it('kills a stuck command and says so', async () => {
    const before = timeoutCount()
    const result = await run(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
      timeout: 200
    })
    expect(result.timedOut).toBe(true)
    expect(timeoutCount()).toBe(before + 1)
  })

  it('does not flag an ordinary failure', async () => {
    const result = await run(process.execPath, ['-e', 'process.exit(2)'], { timeout: 5000 })
    expect(result).toMatchObject({ code: 2, timedOut: false })
  })
})
