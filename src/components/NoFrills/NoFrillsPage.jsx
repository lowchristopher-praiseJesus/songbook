import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { fetchShareWithVersion } from '../../lib/shareApi'
import { parseSbpFile } from '../../lib/parser/sbpParser'
import { readChordPref, writeChordPref } from '../../lib/noFrills'
import { useShareVersionWatch } from '../../hooks/useShareVersionWatch'
import { NoFrillsSong } from './NoFrillsSong'

const FONT_MIN = 13
const FONT_MAX = 30
const FONT_STEP = 2
const FONT_DEFAULT = 17

const ERRORS = {
  expired: 'This link has expired.',
  not_found: 'This link was not found.',
  network_error: "Couldn't load the songs. Check your connection and try again.",
}

const BAR_BUTTON = 'h-11 rounded-xl font-semibold text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300'

function errorCode(err) {
  return ERRORS[err?.code] ? err.code : 'network_error'
}

async function fetchCollection(shareCode) {
  const { buffer, version } = await fetchShareWithVersion(shareCode)
  const parsed = await parseSbpFile(buffer)
  return {
    songs: parsed.songs ?? [],
    collectionName: parsed.collectionName || 'Shared songs',
    lyricsOnly: !!parsed.lyricsOnly,
    version,
  }
}

function smoothScroll(el, top) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  el.scrollTo?.({ top, behavior: reduce ? 'auto' : 'smooth' })
}

/**
 * The No frills link (/?read=CODE): every song of a shared collection on one
 * scrolling page. Read-only — nothing is imported into the visitor's library.
 */
export function NoFrillsPage({ shareCode }) {
  const [data, setData] = useState(null) // { songs, collectionName, lyricsOnly, version }
  const [error, setError] = useState(null)
  const [chordsPref, setChordsPref] = useState(readChordPref)
  const [fontSize, setFontSize] = useState(FONT_DEFAULT)
  const [current, setCurrent] = useState(0)
  const scrollerRef = useRef(null)
  const restoreSongRef = useRef(null)
  const updateAvailable = useShareVersionWatch(shareCode, data?.version ?? null)

  const apply = useCallback((promise) => promise
    .then(loaded => { setData(loaded); setError(null) })
    .catch(err => setError(errorCode(err))), [])

  useEffect(() => {
    let cancelled = false
    fetchCollection(shareCode)
      .then(loaded => { if (!cancelled) { setData(loaded); setError(null) } })
      .catch(err => { if (!cancelled) setError(errorCode(err)) })
    return () => { cancelled = true }
  }, [shareCode])

  const load = () => apply(fetchCollection(shareCode))

  useEffect(() => {
    if (data) document.title = data.collectionName
  }, [data])

  // After Refresh, put the reader back on the song they were reading.
  useLayoutEffect(() => {
    const el = scrollerRef.current
    if (restoreSongRef.current == null || !el || !data) return
    const sections = el.querySelectorAll('[data-song-index]')
    const i = Math.min(restoreSongRef.current, sections.length - 1)
    restoreSongRef.current = null
    if (i >= 0) {
      el.scrollTop = sections[i].offsetTop - 8
      setCurrent(i)
    }
  }, [data])

  function handleScroll() {
    const el = scrollerRef.current
    if (!el) return
    const sections = el.querySelectorAll('[data-song-index]')
    if (sections.length === 0) return
    let i = 0
    sections.forEach((s, k) => { if (s.offsetTop <= el.scrollTop + 40) i = k })
    if (el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 4) i = sections.length - 1
    setCurrent(i)
  }

  function handleNext() {
    const el = scrollerRef.current
    if (!el) return
    const sections = el.querySelectorAll('[data-song-index]')
    if (current >= sections.length - 1) {
      smoothScroll(el, 0)
      setCurrent(0)
      return
    }
    smoothScroll(el, sections[current + 1].offsetTop - 8)
    setCurrent(current + 1)
  }

  function toggleChords() {
    const next = !chordsPref
    setChordsPref(next)
    writeChordPref(next)
  }

  function handleRefresh() {
    restoreSongRef.current = current
    load()
  }

  if (!data) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
        {error ? (
          <>
            <p className="text-base">{ERRORS[error]}</p>
            {error === 'network_error' && (
              <button type="button" onClick={load} className={`${BAR_BUTTON} px-5 bg-indigo-600 hover:bg-indigo-700`}>Retry</button>
            )}
          </>
        ) : (
          <p className="text-base text-gray-500 dark:text-gray-400">Loading songs…</p>
        )}
      </div>
    )
  }

  const { songs, collectionName, lyricsOnly } = data
  const showChords = chordsPref && !lyricsOnly
  const isLast = current >= songs.length - 1

  return (
    <div className="fixed inset-0 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <div
        ref={scrollerRef}
        data-testid="no-frills-scroller"
        onScroll={handleScroll}
        className="absolute inset-0 overflow-y-auto"
        style={{ fontSize: `${fontSize}px` }}
      >
        <div className="relative max-w-2xl mx-auto px-5 pt-7 pb-32">
          <header className="pb-[1em] mb-[0.5em] border-b-2 border-gray-900 dark:border-gray-100">
            <h1 className="text-[1.65em] font-bold leading-tight">{collectionName}</h1>
            <p className="mt-[0.3em] text-[0.8em] text-gray-500 dark:text-gray-400">
              {songs.length} song{songs.length === 1 ? '' : 's'}
            </p>
          </header>
          {songs.length === 0 ? (
            <p className="py-[1.5em] text-gray-500 dark:text-gray-400">No songs in this collection.</p>
          ) : (
            songs.map((song, i) => <NoFrillsSong key={i} song={song} showChords={showChords} index={i} />)
          )}
        </div>
      </div>

      {updateAvailable && (
        <div role="status" className="fixed top-3 inset-x-3 max-w-2xl mx-auto flex items-center gap-3 pl-4 pr-2 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-900 border border-emerald-300 dark:border-emerald-700 shadow-lg">
          <p className="flex-1 text-sm font-medium text-emerald-900 dark:text-emerald-100">Songs were updated</p>
          <button type="button" onClick={handleRefresh} className={`${BAR_BUTTON} px-4 bg-emerald-700 hover:bg-emerald-800`}>Refresh</button>
        </div>
      )}

      <div className="fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] max-w-2xl mx-auto flex items-center gap-2 p-2 rounded-2xl bg-gray-900 dark:bg-gray-800 shadow-xl">
        <button type="button" aria-label="Smaller text" onClick={() => setFontSize(s => Math.max(FONT_MIN, s - FONT_STEP))} className={`${BAR_BUTTON} w-11 bg-gray-700 hover:bg-gray-600`}>A−</button>
        <button type="button" aria-label="Larger text" onClick={() => setFontSize(s => Math.min(FONT_MAX, s + FONT_STEP))} className={`${BAR_BUTTON} w-11 text-lg bg-gray-700 hover:bg-gray-600`}>A+</button>
        {!lyricsOnly && (
          <button
            type="button"
            aria-pressed={showChords}
            onClick={toggleChords}
            className={`${BAR_BUTTON} px-3 flex items-center gap-1.5 ${showChords ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-gray-700 hover:bg-gray-600'}`}
          >
            <span aria-hidden="true" className={`w-2 h-2 rounded-full ${showChords ? 'bg-cyan-200' : 'bg-gray-500'}`} />
            Chords
          </button>
        )}
        {songs.length > 0 && (
          <button type="button" onClick={handleNext} className={`${BAR_BUTTON} flex-1 min-w-0 px-3 flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-700`}>
            {isLast ? 'Back to top' : 'Next song'}
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={isLast ? 'rotate-180' : ''}>
              <path d="M12 5v14M5 12l7 7 7-7" />
            </svg>
          </button>
        )}
      </div>
    </div>
  )
}
