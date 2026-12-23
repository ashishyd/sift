import { describe, expect, it } from 'vitest'
import type { CategoryResult, ScanSummary } from '../../../shared/types'
import { knownSizes, movedRows, stillListed, sumSizes } from './selection'

const item = (path: string, sizeBytes: number): CategoryResult['items'][number] => ({
  path,
  name: path.split('/').pop() ?? path,
  sizeBytes,
  isDirectory: true,
  lastAccessed: null,
  lastModified: null
})

const cat = (label: string, items: CategoryResult['items']): CategoryResult => ({
  id: label,
  label,
  description: '',
  risk: 'safe',
  totalSizeBytes: 0,
  items,
  matchedItemCount: items.length,
  missing: false,
  permissionDenied: false
})

const summary = {
  categories: [
    cat('DerivedData', [item('/Users/me/dd/a', 5), item('/Users/me/dd/b', 3)]),
    cat('Old Disk Images', [item('/Users/me/Downloads/x.iso', 9)])
  ]
} as ScanSummary

describe('knownSizes', () => {
  it('includes items browsed in Explore and duplicate copies', () => {
    const sizes = knownSizes({
      summary,
      folderCache: {
        '/Users/me/dd/a': { entries: [item('/Users/me/dd/a/child', 2)] } as never
      },
      duplicates: { groups: [{ hash: 'h', sizeBytes: 7, files: ['/d/1', '/d/2'] }] } as never
    })
    expect(sumSizes(['/Users/me/dd/a/child', '/d/2', '/Users/me/dd/b', '/unknown'], sizes)).toBe(12)
  })
})

describe('stillListed', () => {
  it('drops selected paths a new scan no longer lists', () => {
    expect(stillListed(new Set(['/Users/me/dd/a', '/gone']), summary)).toEqual(
      new Set(['/Users/me/dd/a'])
    )
  })
})

describe('movedRows', () => {
  it('groups by category, names a lone item, and sorts biggest first', () => {
    const paths = ['/Users/me/dd/a', '/Users/me/dd/b', '/Users/me/Downloads/x.iso', '/o/1', '/o/2']
    expect(movedRows(paths, summary.categories, knownSizes({ summary, folderCache: {} }))).toEqual([
      { label: 'x.iso', note: 'from ~/Downloads', bytes: 9 },
      { label: 'DerivedData', note: '2 item(s)', bytes: 8 },
      { label: 'Other items', note: '2 item(s)', bytes: 0 }
    ])
  })
})
