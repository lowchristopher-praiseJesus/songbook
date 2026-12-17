import { describe, it, expect } from 'vitest'
import { createRef } from 'react'
import { render, screen, getDefaultNormalizer } from '@testing-library/react'
import { SongBody } from '../SongBody'

const noCollapse = { normalizer: getDefaultNormalizer({ collapseWhitespace: false }) }

const sections = [
  {
    label: 'Chorus',
    annotation: 'xx and yy to sing this',
    lines: [
      { type: 'lyric', content: 'Amazing grace', chords: [], annotation: 'sing softly' },
      { type: 'lyric', content: 'How sweet the sound', chords: [], annotation: null },
      { type: 'blank', content: '', chords: [], annotation: null },
    ],
  },
]

describe('SongBody annotation rendering', () => {
  it('renders section annotation when annotationsVisible is true', () => {
    render(<SongBody sections={sections} annotationsVisible={true} />)
    expect(screen.getByText('— xx and yy to sing this')).toBeInTheDocument()
  })

  it('renders line annotation when annotationsVisible is true', () => {
    render(<SongBody sections={sections} annotationsVisible={true} />)
    expect(screen.getByText('— sing softly')).toBeInTheDocument()
  })

  it('hides section annotation when annotationsVisible is false', () => {
    render(<SongBody sections={sections} annotationsVisible={false} />)
    expect(screen.queryByText('— xx and yy to sing this')).not.toBeInTheDocument()
  })

  it('hides line annotation when annotationsVisible is false', () => {
    render(<SongBody sections={sections} annotationsVisible={false} />)
    expect(screen.queryByText('— sing softly')).not.toBeInTheDocument()
  })

  it('defaults annotationsVisible to true when prop omitted', () => {
    render(<SongBody sections={sections} />)
    expect(screen.getByText('— xx and yy to sing this')).toBeInTheDocument()
  })

  it('does not render annotation dash when line.annotation is null', () => {
    render(<SongBody sections={sections} annotationsVisible={true} />)
    expect(screen.queryByText('— null')).not.toBeInTheDocument()
  })
})

describe('SongBody inline strum rendering', () => {
  // Standalone chord line: E with strum ///, A and G without strum
  const standaloneSections = [
    {
      label: 'Intro',
      annotation: null,
      lines: [
        {
          type: 'chord', content: '', annotation: null,
          chords: [
            { chord: 'E', position: 0, strum: '///' },
            { chord: 'A', position: 6, strum: null },
            { chord: 'G', position: 12, strum: null },
          ],
        },
      ],
    },
  ]

  // Lyric line with inline chord strum
  const lyricSections = [
    {
      label: 'Verse',
      annotation: null,
      lines: [
        {
          type: 'lyric', content: 'Amazing grace', annotation: null,
          chords: [{ chord: 'G', position: 0, strum: '////' }],
        },
      ],
    },
  ]

  it('renders chord+strum inline in a standalone chord line', () => {
    const { container } = render(<SongBody sections={standaloneSections} />)
    // E/// at pos 0 (4 chars), cursor→4; A at pos 6, gap=2; cursor→7; G at pos 12, gap=5
    // The chord line div is aria-hidden, so query directly
    const chordDiv = container.querySelector('[aria-hidden="true"]')
    expect(chordDiv?.textContent).toBe('E///  A     G')
  })

  it('renders chord+strum inline above lyrics in a lyric line', () => {
    render(<SongBody sections={lyricSections} />)
    expect(screen.getByText('G////')).toBeInTheDocument()
  })

  it('chord without strum shows chord name only', () => {
    render(<SongBody sections={standaloneSections} />)
    // Chord line text should not show "Anull" or similar
    expect(screen.queryByText(/null/)).not.toBeInTheDocument()
  })

  // The chord anchor is the inline-block span that holds one lyric character with the
  // absolute-positioned chord label above it.
  function chordAnchors(container) {
    return [...container.querySelectorAll('span.relative.inline-block')]
  }

  it('does not reserve minWidth for an isolated mid-word chord (no word splitting)', () => {
    const sections = [{
      label: null,
      lines: [{
        type: 'lyric',
        content: 'beloved is the most beautiful',
        // Em mid-word over the second char; C far away near the end → no collision
        chords: [{ chord: 'Em', position: 1, strum: null }, { chord: 'C', position: 25, strum: null }],
        annotation: null,
      }],
    }]
    const { container } = render(<SongBody sections={sections} />)
    const anchors = chordAnchors(container)
    expect(anchors).toHaveLength(2)
    // Neither chord should reserve width — the word must not be split.
    expect(anchors.every(a => a.style.minWidth === '')).toBe(true)
  })

  // Spacers are the only elements that add width to make room for a wide chord label.
  function spacers(container) {
    return [...container.querySelectorAll('[data-chord-spacer]')]
  }

  // Text of the lyric line as laid out, with each spacer shown as '|'.
  function layoutText(container) {
    const line = container.querySelector('.leading-relaxed > span')
    let out = ''
    const walk = (node) => {
      if (node.nodeType === 3) { out += node.textContent; return }
      if (node.getAttribute?.('aria-hidden') === 'true') return // chord label
      if (node.hasAttribute?.('data-chord-spacer')) { out += '|'; return }
      node.childNodes.forEach(walk)
    }
    walk(line)
    return out
  }

  function lyricLine(content, chords) {
    return [{ label: null, lines: [{ type: 'lyric', content, chords, annotation: null }] }]
  }

  function labelShift(container, chordText) {
    const label = [...container.querySelectorAll('span[aria-hidden="true"]')].find(l => l.textContent === chordText)
    const shifter = label.closest('[data-chord-shift]')
    return shifter ? parseFloat(shifter.style.left) : 0
  }

  it('nudges the next chord right instead of splitting the word when both are in one word', () => {
    // Dm7 (wide) immediately followed by G one char later in the same word.
    const { container } = render(<SongBody sections={lyricLine('abcdef', [
      { chord: 'Dm7', position: 0, strum: null },
      { chord: 'G', position: 1, strum: null },
    ])} />)
    expect(layoutText(container)).toBe('abcdef')
    expect(labelShift(container, 'G')).toBeGreaterThan(0)
    expect(labelShift(container, 'Dm7')).toBe(0)
  })

  it('keeps "embrace" whole with Dsus4 and D on its first and last letters', () => {
    // From "Worthy Is The Lamb": Dsus4 over the first "e", D over the last "e",
    // D/F# past the end of the text.
    const { container } = render(<SongBody sections={lyricLine('Is your forgiveness and embrace.', [
      { chord: 'Dsus4', position: 24, strum: null },
      { chord: 'D', position: 30, strum: null },
      { chord: 'D/F#', position: 33, strum: null },
    ])} />)
    // Room after the whole word (the trailing D/F# anchor follows it), none inside.
    expect(layoutText(container)).toMatch(/^Is your forgiveness and embrace\.\|\s*$/)
    expect(labelShift(container, 'D')).toBeGreaterThan(0)
  })

  it('never gives a chord anchor letter extra width (that splits the word)', () => {
    const { container } = render(<SongBody sections={lyricLine('abcdef', [
      { chord: 'Dm7', position: 0, strum: null },
      { chord: 'G', position: 1, strum: null },
    ])} />)
    expect(chordAnchors(container).every(a => a.style.minWidth === '')).toBe(true)
  })

  it('puts the room for a wide mid-word chord at the next word gap, not inside the word', () => {
    // From "Worthy Is The Lamb": Dsus4 over the "y" of "you", D over "paid".
    // The label is wider than "you " so room is needed — but "you" must stay whole.
    const content = 'Thank you for the price you paid.'
    const { container } = render(<SongBody sections={lyricLine(content, [
      { chord: 'C', position: 18, strum: null },
      { chord: 'Dsus4', position: 24, strum: null },
      { chord: 'D', position: 29, strum: null },
      { chord: 'G', position: 31, strum: null },
    ])} />)
    expect(layoutText(container)).toBe('Thank you for the price you| paid.')
  })

  it('makes room before chords that sit past the end of the lyric', () => {
    // From "Worthy Is The Lamb": D over the last letter, D/F# after the text.
    // D/F# is drawn right where the text ends, so D needs room there or they
    // run together as "DD/F#".
    const { container } = render(<SongBody sections={lyricLine('embrace', [
      { chord: 'D', position: 6, strum: null },
      { chord: 'D/F#', position: 9, strum: null },
    ])} />)
    expect(spacers(container)).toHaveLength(1)
    expect(layoutText(container)).toMatch(/^embrace\|/)
  })

  it('counts spaces and punctuation as narrow when deciding whether chords fit', () => {
    // From "Worthy Is The Lamb" as stored: `Worthy is the [Am]Lamb[G/B],    [C]`.
    // A comma and four spaces are far narrower than five letters, so G/B
    // needs extra room or it is drawn on top of the trailing C.
    const { container } = render(<SongBody sections={lyricLine('Worthy is the Lamb,    ', [
      { chord: 'Am', position: 14, strum: null },
      { chord: 'G/B', position: 18, strum: null },
      { chord: 'C', position: 23, strum: null },
    ])} />)
    expect(spacers(container)).toHaveLength(1)
    // The room goes after the lyric, never inside "Lamb,".
    expect(layoutText(container)).toMatch(/^Worthy is the Lamb, +\|/)
  })

  it('adds no room when the lyric already separates the chords', () => {
    const { container } = render(<SongBody sections={lyricLine('Thank you for the cross, Lord.', [
      { chord: 'G', position: 0, strum: null },
      { chord: 'G/B', position: 10, strum: null },
      { chord: 'C', position: 18, strum: null },
    ])} />)
    expect(spacers(container)).toHaveLength(0)
  })
})

describe('SongBody section heading badge', () => {
  it('renders section label inside a span with left-accent border style', () => {
    render(<SongBody sections={[{ label: 'Verse 1', lines: [] }]} />)
    const badge = screen.getByText('Verse 1')
    expect(badge.tagName).toBe('SPAN')
    expect(badge.style.borderLeft).toContain('3px solid')
    expect(badge.style.paddingLeft).toBe('8px')
  })
})

describe('SongBody sectionRefs', () => {
  it('attaches sectionRefs to section root divs', () => {
    const ref0 = createRef()
    const ref1 = createRef()
    render(
      <SongBody
        sections={[
          { label: 'Intro', lines: [] },
          { label: 'Verse 1', lines: [] },
        ]}
        sectionRefs={[ref0, ref1]}
      />
    )
    expect(ref0.current).not.toBeNull()
    expect(ref1.current).not.toBeNull()
    expect(ref0.current).toHaveAttribute('data-section')
    expect(ref1.current).toHaveAttribute('data-section')
  })

  it('renders without error when sectionRefs is omitted', () => {
    expect(() =>
      render(<SongBody sections={[{ label: 'Intro', lines: [] }]} />)
    ).not.toThrow()
  })
})

describe('SongBody {highlight:} annotations', () => {
  const hl = [{
    label: 'Bridge',
    annotation: 'build here',
    annotationHighlight: true,
    lines: [
      { type: 'lyric', content: 'Amazing grace', chords: [], annotation: 'key change', annotationHighlight: true },
      { type: 'lyric', content: 'How sweet', chords: [], annotation: 'plain note' },
    ],
  }]

  it('renders highlighted section and line annotations with the highlighter style', () => {
    render(<SongBody sections={hl} annotationsVisible={true} />)
    expect(screen.getByText('build here')).toHaveClass('annotation-highlight')
    expect(screen.getByText('key change')).toHaveClass('annotation-highlight')
  })

  it('keeps plain notes unhighlighted', () => {
    render(<SongBody sections={hl} annotationsVisible={true} />)
    expect(screen.getByText('— plain note')).not.toHaveClass('annotation-highlight')
  })

  it('hides highlights when annotations are hidden', () => {
    render(<SongBody sections={hl} annotationsVisible={false} />)
    expect(screen.queryByText('key change')).toBeNull()
  })
})

describe('SongBody with chords hidden', () => {
  const chordOnly = (lines) => [{ label: 'Intro', annotation: null, lines }]
  const chordLine = { type: 'chord', content: '', chords: [{ chord: 'C', position: 0, strum: null }, { chord: 'G', position: 6, strum: null }], annotation: null }

  it('says so when a section has only chords', () => {
    render(<SongBody sections={chordOnly([chordLine])} lyricsOnly />)
    expect(screen.getByText('Chords only · hidden')).toBeInTheDocument()
  })

  it('shows the chords, not the note, when chords are on', () => {
    render(<SongBody sections={chordOnly([chordLine])} />)
    expect(screen.queryByText('Chords only · hidden')).not.toBeInTheDocument()
  })

  it('adds no note to a section that still has lyrics', () => {
    render(<SongBody sections={chordOnly([chordLine, { type: 'lyric', content: 'O holy night', chords: [], annotation: null }])} lyricsOnly />)
    expect(screen.queryByText('Chords only · hidden')).not.toBeInTheDocument()
  })

  it('adds no note to a section with no chords at all', () => {
    render(<SongBody sections={chordOnly([{ type: 'blank', content: '', chords: [], annotation: null }])} lyricsOnly />)
    expect(screen.queryByText('Chords only · hidden')).not.toBeInTheDocument()
  })
})
