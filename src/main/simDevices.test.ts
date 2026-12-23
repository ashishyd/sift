import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ dialog: {} }))

import { deleteSimulatorDevice, parseSimulatorDevices } from './hiddenSpace'

const json = JSON.stringify({
  devices: {
    'com.apple.CoreSimulator.SimRuntime.iOS-26-3': [
      {
        udid: '11111111-2222-3333-4444-555555555555',
        name: 'iPhone 17 Pro',
        state: 'Shutdown',
        isAvailable: false,
        dataPathSize: 3000,
        logPathSize: 10,
        lastUsedAt: '2026-05-08T11:18:23Z'
      },
      {
        udid: 'AAAAAAAA-2222-3333-4444-555555555555',
        name: 'iPhone Air',
        state: 'Booted',
        isAvailable: true,
        dataPathSize: 9000
      }
    ],
    'com.apple.CoreSimulator.SimRuntime.watchOS-26-0': []
  }
})

describe('parseSimulatorDevices', () => {
  it('lists devices largest first with runtime, availability and booted state', () => {
    const d = parseSimulatorDevices(json)
    expect(d.map((x) => x.name)).toEqual(['iPhone Air', 'iPhone 17 Pro'])
    expect(d[0]).toMatchObject({ runtime: 'iOS 26.3', booted: true, available: true })
    expect(d[1]).toMatchObject({ sizeBytes: 3010, booted: false, available: false })
  })

  it('returns nothing for unreadable output', () => {
    expect(parseSimulatorDevices('not json')).toEqual([])
    expect(parseSimulatorDevices('{}')).toEqual([])
  })
})

describe('deleteSimulatorDevice', () => {
  it('refuses an id that is not a UDID before doing anything', async () => {
    await expect(deleteSimulatorDevice('all', 'x')).rejects.toThrow('Invalid device id')
  })
})
