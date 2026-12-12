import { lineSegments, songSubtitle } from '../../lib/noFrills'

// Sizes are in em so the page's zoom (font size on the scroller) scales everything.
const CHORD = 'text-[0.85em] font-bold text-indigo-700 dark:text-indigo-300'

function Line({ line, showChords }) {
  if (line.type === 'blank') return <div className="h-[0.6em]" />

  if (line.type === 'chord') {
    if (!showChords) return null
    return (
      <div className={`flex flex-wrap gap-x-[1.2em] mb-[0.2em] ${CHORD}`}>
        {line.chords.map((c, i) => <span key={i}>{c.chord}</span>)}
      </div>
    )
  }

  if (!showChords || line.chords.length === 0) {
    return <p className="leading-snug mb-[0.15em] whitespace-pre-wrap">{line.content}</p>
  }

  return (
    <div className="flex flex-wrap items-end leading-snug mb-[0.35em]">
      {lineSegments(line).map((seg, i) => (
        <span key={i} className="inline-flex flex-col">
          <span className={`min-h-[1.2em] pr-[0.35em] ${CHORD}`}>{seg.chord}</span>
          <span className="whitespace-pre-wrap">{seg.text}</span>
        </span>
      ))}
    </div>
  )
}

export function NoFrillsSong({ song, showChords, index }) {
  const subtitle = songSubtitle(song.meta, showChords)
  return (
    <section data-song-index={index} className="py-[1.3em] border-b border-gray-200 dark:border-gray-700">
      <h2 className="text-[1.3em] font-bold leading-tight">{song.meta?.title || 'Untitled'}</h2>
      {subtitle && <p className="mt-[0.25em] text-[0.75em] text-gray-500 dark:text-gray-400">{subtitle}</p>}
      <div className="mt-[0.8em]">
        {(song.sections ?? []).map((section, si) => (
          <div key={si} className="mb-[0.8em]">
            {section.label && (
              <p className="mb-[0.25em] text-[0.7em] font-semibold text-indigo-600 dark:text-indigo-400">{section.label}</p>
            )}
            {section.lines.map((line, li) => <Line key={li} line={line} showChords={showChords} />)}
          </div>
        ))}
      </div>
    </section>
  )
}
