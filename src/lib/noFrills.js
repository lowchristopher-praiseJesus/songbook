// Helpers for the No frills link: a one-page, read-only view of a shared
// collection at /?read=CODE. It reads the same share as the App link
// (/?share=CODE), so one Push Update refreshes both.

const CHORD_PREF_KEY = 'songsheet_nofrills_chords'

export function noFrillsUrl(origin, shareCode) {
  return `${origin}/?read=${shareCode}`
}

export function appShareUrl(origin, shareCode) {
  return `${origin}/?share=${shareCode}`
}

/**
 * Split a parsed lyric line into chord-over-text segments.
 * @param {{content: string, chords: {chord: string, position: number}[]}} line
 * @returns {{chord: string, text: string}[]}
 */
export function lineSegments(line) {
  const content = line.content ?? ''
  const chords = [...(line.chords ?? [])].sort((a, b) => a.position - b.position)
  if (chords.length === 0) return [{ chord: '', text: content }]

  const segments = []
  if (chords[0].position > 0) segments.push({ chord: '', text: content.slice(0, chords[0].position) })
  chords.forEach((c, i) => {
    const end = i + 1 < chords.length ? chords[i + 1].position : content.length
    segments.push({ chord: c.chord, text: content.slice(c.position, end) })
  })
  return segments
}

/** Author, plus the key only when chords are shown. */
export function songSubtitle(meta, showChords) {
  const parts = []
  if (meta?.artist) parts.push(meta.artist)
  if (showChords && meta?.key) parts.push(`Key ${meta.key}`)
  return parts.join(' · ')
}

export function readChordPref() {
  try {
    return localStorage.getItem(CHORD_PREF_KEY) !== 'false'
  } catch {
    return true
  }
}

export function writeChordPref(on) {
  try {
    localStorage.setItem(CHORD_PREF_KEY, on ? 'true' : 'false')
  } catch {
    // Storage blocked (e.g. private mode): the choice lasts for this visit only.
  }
}
