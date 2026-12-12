import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  noFrillsUrl,
  appShareUrl,
  lineSegments,
  songSubtitle,
  readChordPref,
  writeChordPref,
} from '../noFrills'

describe('share URLs', () => {
  it('builds the No frills and App links from the same code', () => {
    expect(noFrillsUrl('https://x.app', 'AB12')).toBe('https://x.app/?read=AB12')
    expect(appShareUrl('https://x.app', 'AB12')).toBe('https://x.app/?share=AB12')
  })
})

describe('lineSegments', () => {
  it('splits the lyric at each chord position', () => {
    expect(lineSegments({
      content: 'Amazing grace how sweet',
      chords: [{ chord: 'G', position: 0 }, { chord: 'C', position: 8 }],
    })).toEqual([{ chord: 'G', text: 'Amazing ' }, { chord: 'C', text: 'grace how sweet' }])
  })

  it('keeps text before the first chord as a chordless segment', () => {
    expect(lineSegments({ content: 'That saved', chords: [{ chord: 'D', position: 5 }] }))
      .toEqual([{ chord: '', text: 'That ' }, { chord: 'D', text: 'saved' }])
  })

  it('gives a chord past the end of the lyric empty text', () => {
    expect(lineSegments({ content: 'end', chords: [{ chord: 'G', position: 3 }] }))
      .toEqual([{ chord: '', text: 'end' }, { chord: 'G', text: '' }])
  })

  it('returns the whole lyric when there are no chords', () => {
    expect(lineSegments({ content: 'plain', chords: [] })).toEqual([{ chord: '', text: 'plain' }])
  })
})

describe('songSubtitle', () => {
  it('shows author and key with chords on', () => {
    expect(songSubtitle({ artist: 'John Newton', key: 'G' }, true)).toBe('John Newton · Key G')
  })
  it('shows only the author with chords off', () => {
    expect(songSubtitle({ artist: 'John Newton', key: 'G' }, false)).toBe('John Newton')
  })
  it('shows only the key when there is no author', () => {
    expect(songSubtitle({ key: 'G' }, true)).toBe('Key G')
    expect(songSubtitle({ key: 'G' }, false)).toBe('')
  })
})

describe('chord preference', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.restoreAllMocks())

  it('defaults to chords on and remembers a change', () => {
    expect(readChordPref()).toBe(true)
    writeChordPref(false)
    expect(localStorage.getItem('songsheet_nofrills_chords')).toBe('false')
    expect(readChordPref()).toBe(false)
    writeChordPref(true)
    expect(readChordPref()).toBe(true)
  })

  it('falls back to chords on when storage throws', () => {
    vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    expect(readChordPref()).toBe(true)
    expect(() => writeChordPref(false)).not.toThrow()
  })
})
