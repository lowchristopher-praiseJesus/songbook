import React from 'react'
import { COLUMN_GAP_PX, MAX_COLS } from '../../hooks/useFitToScreen'

const NARROW_CHARS = ".,;:'’!|()[]ilIjtf\""
const WIDE_CHARS = 'mwMW'

// Empty room that keeps a wide chord label from running into the next chord.
function ChordSpacer({ width }) {
  return <span data-chord-spacer="" className="inline-block" style={{ width: `${width}em` }} />
}

// Nudges a chord label right of its letter. The wrapper keeps the lyric font,
// so `em` here is the lyric em the room calculation uses (the label's own font
// is smaller).
function ChordShift({ em, children }) {
  if (!em) return children
  return (
    <span data-chord-shift="" className="absolute top-0" style={{ left: `${em}em` }}>
      {children}
    </span>
  )
}

function ChordedLine({ line, fontSize, fitMode }) {
  const text = line.content
  const chords = line.chords ?? []
  const chordFontSize = Math.max(11, (fontSize ?? 16) - 3)

  if (chords.length === 0) {
    return <span>{text}</span>
  }

  // Build a position → chord object lookup (includes strum).
  const chordAt = new Map(chords.map((c) => [c.position, c]))

  // A chord label is absolute-positioned above its anchor letter, so it only needs
  // extra room when it is wider than the lyric text between it and the NEXT chord.
  // That room must not go on the anchor letter itself: widening one letter splits
  // the word ("y[Dsus4]ou" → "y      ou"). Instead:
  //  - if there is a word gap before the next chord, a spacer of just the missing
  //    width goes in the last such gap, so words stay whole and chords stay aligned;
  //  - if the next chord is in the same word, its label is nudged right by the
  //    missing width (slightly off its letter) rather than splitting the word;
  //  - if the next chord is past the end of the text, the spacer goes after the
  //    last word, where those trailing chords are drawn.
  // Approximate width of the lyric text between two chords, in lyric em.
  // Characters differ a lot in a proportional font: a run of spaces after a
  // comma is about half as wide as the same number of letters, and treating
  // them alike let "G/B" sit on top of the next chord (`Lamb[G/B],    [C]`).
  const charEm = (ch) => (ch === ' ' ? 0.28 : NARROW_CHARS.includes(ch) ? 0.3 : WIDE_CHARS.includes(ch) ? 0.85 : 0.55)
  const textEm = (from, to) => { let em = 0; for (let k = from; k < to; k++) em += charEm(text[k]); return em }
  const chordEmFor = (chordText) => chordText.length * 0.7 + 0.3
  const sortedChords = [...chords].sort((a, b) => a.position - b.position)
  // Trailing chords (past lyric text) have no lyric chars providing spacing —
  // always reserve their full width so consecutive trailing chords don't overlap.
  const chordNeedsWidth = (position) => position >= text.length

  // char index → spacer width (em) to insert immediately before that index.
  const spacerBefore = new Map()
  // char index → how far (em) that chord's label is nudged right of its letter.
  const labelShift = new Map()
  for (let ci = 0; ci < sortedChords.length; ci++) {
    const { position, chord, strum } = sortedChords[ci]
    const next = sortedChords[ci + 1]
    if (position >= text.length || !next) continue
    // Chords past the text are drawn right where the text ends, not at their
    // column, so the lyric only separates us from them up to the end of the text.
    const end = Math.min(next.position, text.length)
    const labelEndEm = (labelShift.get(position) ?? 0) + chordEmFor(chord + (strum || ''))
    const deficitEm = labelEndEm - textEm(position, end)
    if (deficitEm <= 0) continue
    const lastSpace = text.lastIndexOf(' ', end - 1)
    if (lastSpace > position || next.position >= text.length) {
      const at = lastSpace > position ? lastSpace : end
      spacerBefore.set(at, (spacerBefore.get(at) ?? 0) + deficitEm)
    } else {
      labelShift.set(next.position, deficitEm)
    }
  }
  const spacerPart = (at) => ({ type: 'spacer', width: spacerBefore.get(at), key: at })

  // Segment the text into word-groups (non-space runs) and spaces.
  // Each word-group is wrapped in white-space:nowrap so that inline-block
  // chord anchors inside a word never create a spurious line-break point
  // between them and the adjacent characters of the same word.
  // A spacer for index i belongs at the end of the group that ends at i, so it
  // stays attached to the word before the gap (and wraps with it).
  const groups = []
  let i = 0
  while (i < text.length) {
    if (text[i] === ' ') {
      if (chordAt.has(i)) {
        const c = chordAt.get(i)
        const parts = [{ type: 'chord', chord: c.chord, strum: c.strum, char: ' ', key: i }]
        if (spacerBefore.has(i + 1)) parts.push(spacerPart(i + 1))
        groups.push({ type: 'word', parts, key: i })
      } else {
        groups.push({ type: 'space', key: i, spacer: spacerBefore.has(i + 1) ? spacerPart(i + 1) : null })
      }
      i++
    } else {
      const groupStart = i
      const parts = []
      let bufStart = i
      let buf = ''
      while (i < text.length && text[i] !== ' ') {
        if (chordAt.has(i)) {
          if (buf) { parts.push({ type: 'text', text: buf, key: bufStart }); buf = '' }
          const c = chordAt.get(i)
          parts.push({ type: 'chord', chord: c.chord, strum: c.strum, char: text[i], key: i })
          bufStart = i + 1
        } else {
          buf += text[i]
        }
        i++
      }
      if (buf) parts.push({ type: 'text', text: buf, key: bufStart })
      if (spacerBefore.has(i)) parts.push(spacerPart(i))
      groups.push({ type: 'word', parts, key: groupStart })
    }
  }

  // Chords positioned at or past end of text (e.g. chord aligned beyond last lyric char)
  for (const { chord, strum, position } of chords) {
    if (position >= text.length) {
      groups.push({ type: 'word', parts: [{ type: 'chord', chord, strum, char: ' ', key: position }], key: position })
    }
  }

  return (
    <span style={{ whiteSpace: 'pre-wrap' }}>
      {groups.map((group) => {
        if (group.type === 'space') {
          return (
            <span key={`sp${group.key}`}>
              {' '}
              {group.spacer && <ChordSpacer width={group.spacer.width} />}
            </span>
          )
        }
        return (
          <span key={`w${group.key}`} style={{ whiteSpace: 'nowrap' }}>
            {group.parts.map((part, pi) =>
              part.type === 'text'
                ? <span key={`t${part.key}`}>{part.text}</span>
                : part.type === 'spacer'
                ? <ChordSpacer key={`s${part.key}`} width={part.width} />
                : (
                  <span
                    key={`c${part.key}`}
                    className="relative inline-block"
                    style={{
                      paddingTop: '1.3em',
                      // Only trailing chords (past the lyric) reserve their own width.
                      // Others overhang the following letters; any room they need comes
                      // from a ChordSpacer at a word gap. See spacerBefore above.
                      ...(chordNeedsWidth(part.key)
                        ? { minWidth: `${chordEmFor(part.chord + (part.strum || ''))}em` }
                        : {}),
                    }}
                  >
                    <ChordShift em={labelShift.get(part.key)}>
                      <span
                        className="absolute top-0 left-0 font-bold whitespace-nowrap select-none"
                        style={fitMode
                          ? { fontSize: 'max(11px, calc(var(--fit-fs, 16px) + var(--chord-size-offset, -3px)))', lineHeight: 1.2, fontFamily: 'var(--chord-font)', color: 'var(--chord-color-active)' }
                          : { fontSize: 'max(11px, calc(var(--lyrics-size, 16px) + var(--chord-size-offset, -3px)))', lineHeight: 1.2, fontFamily: 'var(--chord-font)', color: 'var(--chord-color-active)' }
                        }
                        aria-hidden="true"
                      >
                        {part.chord}{part.strum || ''}
                      </span>
                    </ChordShift>
                    {part.char === ' ' ? ' ' : part.char}
                  </span>
                )
            )}
          </span>
        )
      })}
    </span>
  )
}

const SongSection = React.forwardRef(function SongSection(
  { section, fontSize, performanceMode, lyricsOnly, fitMode, annotationsVisible = true, paginated = false },
  ref
) {
  const lines = section.lines

  // Pre-compute which chord-only lines will be absorbed into a following lyric line
  // (scanning forward past any blank lines to find the next non-blank line).
  const absorbedChordLines = new Set()
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].type === 'chord') {
      let j = i + 1
      while (j < lines.length && lines[j].type === 'blank') j++
      if (j < lines.length && lines[j].type === 'lyric') {
        absorbedChordLines.add(i)
      }
    }
  }

  // With chords hidden, a section of chords only (an intro, a break) would show
  // nothing under its heading and look like a failed import, so say why.
  const chordsOnlyHidden = lyricsOnly
    && lines.some(l => l.type === 'chord' && (l.chords ?? []).length > 0)
    && !lines.some(l => l.type === 'lyric')

  return (
    <div ref={ref} className="mb-8" data-section>
      {section.label && (
        <h3
          className="mb-3"
          style={paginated ? { breakAfter: 'avoid' } : undefined}
        >
          <span
            className="inline-block font-semibold uppercase tracking-widest"
            style={{
              fontFamily: 'var(--section-font)',
              fontSize: 'var(--section-size)',
              color: 'var(--section-color-active)',
              borderLeft: '3px solid var(--section-color-active)',
              paddingLeft: '8px',
            }}
          >
            {section.label}
          </span>
          {annotationsVisible && section.annotation && (
            <span
              className="ml-2 font-normal normal-case tracking-normal italic"
              style={{ fontFamily: 'var(--annotation-font)', fontSize: 'var(--annotation-size)', color: 'var(--annotation-color-active)' }}
            >
              — {section.annotationHighlight
                ? <mark className="annotation-highlight">{section.annotation}</mark>
                : section.annotation}
            </span>
          )}
        </h3>
      )}
      {chordsOnlyHidden && (
        <p data-chords-only-hidden className="italic text-gray-500 dark:text-gray-400" style={{ fontSize: fitMode ? 'calc(var(--fit-fs, 16px) * 0.8)' : '0.875rem' }}>
          Chords only · hidden
        </p>
      )}
      <div className="space-y-0">
        {lines.map((line, i) => {
          if (line.type === 'blank') {
            return <div key={i} className="h-4" />
          }
          if (line.type === 'chord') {
            // In lyrics-only mode, skip all chord lines
            if (lyricsOnly) return null
            // If this chord line will be absorbed into a following lyric, skip it —
            // chords will be merged into the lyric line below.
            if (absorbedChordLines.has(i)) return null
            // Standalone chord line (e.g. instrumental break with no lyric below).
            // Render each chord as an inline-block span with minWidth (same coefficient
            // as ChordedLine) so proportional fonts never cause adjacent chords to overlap.
            const chords = line.chords ?? []
            const sorted = [...chords].sort((a, b) => a.position - b.position)
            const parts = []
            let cursor = 0
            for (let ci = 0; ci < sorted.length; ci++) {
              const { chord, position, strum } = sorted[ci]
              const chordText = chord + (strum || '')
              const gap = position - cursor
              if (gap > 0) parts.push(<span key={`g${ci}`} style={{ whiteSpace: 'pre' }}>{' '.repeat(gap)}</span>)
              parts.push(<span key={`ch${ci}`} style={{ display: 'inline-block', minWidth: `${chordText.length * 0.7 + 0.3}em` }}>{chordText}</span>)
              cursor = position + chordText.length
            }
            return (
              <div
                key={i}
                className="font-bold leading-none mb-1"
                style={fitMode
                  ? { fontSize: 'max(12px, calc(var(--fit-fs, 16px) + var(--chord-size-offset, -3px)))', fontFamily: 'var(--chord-font)', color: 'var(--chord-color-active)' }
                  : { fontSize: 'max(12px, calc(var(--lyrics-size, 16px) + var(--chord-size-offset, -3px)))', fontFamily: 'var(--chord-font)', color: 'var(--chord-color-active)' }
                }
                aria-hidden="true"
              >
                {parts}
              </div>
            )
          }
          // Lyric line — merge chords from any preceding absorbed chord line
          // (scanning backward past blank lines) so they all render uniformly.
          let effectiveChords = line.chords ?? []
          let j = i - 1
          while (j >= 0 && lines[j].type === 'blank') j--
          if (j >= 0 && lines[j].type === 'chord' && absorbedChordLines.has(j)) {
            const merged = [...(lines[j].chords ?? []), ...effectiveChords]
            merged.sort((a, b) => a.position - b.position)
            effectiveChords = merged
          }
          const chordsForLine = lyricsOnly ? [] : effectiveChords
          const effectiveLine = { ...line, chords: chordsForLine }
          return (
            <div
              key={i}
              className="leading-relaxed"
              style={fitMode
                ? { fontSize: 'var(--fit-fs, 16px)', fontFamily: 'var(--lyrics-font)', color: 'var(--lyrics-color-active)' }
                : { fontSize, fontFamily: 'var(--lyrics-font)', color: 'var(--lyrics-color-active)' }
              }
            >
              <ChordedLine line={effectiveLine} fontSize={fontSize} fitMode={fitMode} />
              {annotationsVisible && line.annotation && (
                <span
                  className="ml-2 italic"
                  style={{ fontFamily: 'var(--annotation-font)', fontSize: 'var(--annotation-size)', color: 'var(--annotation-color-active)' }}
                >
                  — {line.annotationHighlight
                    ? <mark className="annotation-highlight">{line.annotation}</mark>
                    : line.annotation}
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
})

export function SongBody({
  sections,
  fontSize = 16,
  performanceMode = false,
  lyricsOnly = false,
  fitMode = false,
  fitColumns,
  paginated = false,
  totalColumns,
  currentPage = 0,
  pageColWidth,
  availableHeight,
  annotationsVisible = true,
  sectionRefs,
  overlay = null,
}) {
  if (!sections?.length) return null

  if (fitMode && paginated && totalColumns && pageColWidth) {
    // pageWidth = the clip width: exactly 3 columns plus the 2 internal gaps
    // between them. overflowX:hidden shows just those 3 columns.
    const pageWidth = MAX_COLS * pageColWidth + (MAX_COLS - 1) * COLUMN_GAP_PX
    // pageStep = how far the flow must slide to bring the NEXT page's first
    // column to the left border. Column k starts at k*(colWidth+gap), so
    // advancing 3 columns = 3*(colWidth+gap) = 3 columns + 3 gaps (the trailing
    // gap after the 3rd column is part of the pitch to the 4th). pageWidth is
    // 3 columns + only 2 gaps, so reusing it for the translate would be short
    // by one gap per page — the first visible column would drift right by 32px
    // each page and the last column would clip, spilling onto the next page.
    const pageStep = MAX_COLS * (pageColWidth + COLUMN_GAP_PX)
    const flowWidth = totalColumns * pageColWidth + (totalColumns - 1) * COLUMN_GAP_PX
    return (
      <div className="py-4" style={{ width: `${pageWidth}px`, overflowX: 'hidden' }}>
        <div
          className="transition-transform duration-200 ease-out"
          style={{
            // `position: relative` makes this div the containing block for
            // an absolutely positioned overlay (the annotation ink canvas),
            // so the overlay sizes itself to the full multi-page flow and
            // slides with the SAME translateX as the content below it —
            // instead of anchoring to a distant ancestor sized to just one
            // page, which is what let ink drawn on one page bleed into every
            // other page.
            position: 'relative',
            width: `${flowWidth}px`,
            columnWidth: `${pageColWidth}px`,
            columnGap: `${COLUMN_GAP_PX}px`,
            columnFill: 'auto',
            height: `${availableHeight}px`,
            transform: `translateX(-${currentPage * pageStep}px)`,
          }}
        >
          {sections.map((section, i) => (
            <SongSection
              key={i}
              ref={sectionRefs?.[i]}
              section={section}
              fontSize={fontSize}
              performanceMode={performanceMode}
              lyricsOnly={lyricsOnly}
              fitMode={fitMode}
              annotationsVisible={annotationsVisible}
              paginated
            />
          ))}
          {overlay}
        </div>
      </div>
    )
  }

  return (
    <div
      className="py-4"
      style={fitMode && fitColumns ? { columnCount: fitColumns } : undefined}
    >
      {sections.map((section, i) => (
        <SongSection
          key={i}
          ref={sectionRefs?.[i]}
          section={section}
          fontSize={fontSize}
          performanceMode={performanceMode}
          lyricsOnly={lyricsOnly}
          fitMode={fitMode}
          annotationsVisible={annotationsVisible}
        />
      ))}
      {overlay}
    </div>
  )
}
