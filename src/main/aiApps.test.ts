import { describe, expect, it } from 'vitest'
import { AI_APP_DEFS } from './aiApps'

describe('AI_APP_DEFS', () => {
  it('never marks chats, sessions or settings clearable', () => {
    const kept = ['agent-sessions', 'cli-transcripts', 'state-db', 'chat-data', 'codex-home']
    const clearable = AI_APP_DEFS.flatMap((a) => a.components).filter(
      (c) => kept.includes(c.id) && c.clearable
    )
    expect(clearable).toEqual([])
  })
})
