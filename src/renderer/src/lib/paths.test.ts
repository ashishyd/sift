import { describe, expect, it } from 'vitest'
import { splitPath } from './paths'

describe('splitPath', () => {
  it('shortens the home folder and separates the name', () => {
    expect(splitPath('/Users/me/Documents/Launch/demo.mov')).toEqual({
      dir: '~/Documents/Launch',
      name: 'demo.mov'
    })
    expect(splitPath('/Users/me/demo.mov')).toEqual({ dir: '~', name: 'demo.mov' })
  })

  it('leaves other roots and Windows paths alone', () => {
    expect(splitPath('/Volumes/Work/a.zip')).toEqual({ dir: '/Volumes/Work', name: 'a.zip' })
    expect(splitPath('/a.zip')).toEqual({ dir: '/', name: 'a.zip' })
    expect(splitPath('C:\\Users\\me\\a.zip')).toEqual({ dir: 'C:\\Users\\me', name: 'a.zip' })
  })
})
