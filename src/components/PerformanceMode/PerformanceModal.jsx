// src/components/PerformanceMode/PerformanceModal.jsx
import { useEffect, useRef, useState, useCallback } from 'react'
import { useLibraryStore } from '../../store/libraryStore'
import { loadSong } from '../../lib/storage'
import { SongBody } from '../SongList/SongBody'
import { useSwipeNavigation } from '../../hooks/useSwipeNavigation'
import { ChordStrip } from '../Chords/ChordStrip'
import { useScrollSettings } from '../../hooks/useScrollSettings'
import { useAutoScroll } from '../../hooks/useAutoScroll'
import { useWakeLock } from '../../hooks/useWakeLock'
import { formatDuration } from '../../lib/formatDuration'
import { ChordsHiddenNotice } from '../SongList/ChordsHiddenNotice'

export function PerformanceModal({ song: initialSong, sections: initialSections, navOrder = [], lyricsOnly = false, hideChordDiagram = false, onClose, onShowChords = null }) {
  const selectSong = useLibraryStore(s => s.selectSong)

  // Local state so swipe navigation updates both song metadata and content
  const [song, setSong] = useState(initialSong)
  const [sections, setSections] = useState(initialSections)
  const [swipeDir, setSwipeDir] = useState(null)
  const [chordsOpen, setChordsOpen] = useState(true)

  const containerRef = useRef()
  const { targetDuration, setTargetDuration } = useScrollSettings(song.id)
  const { isScrolling, start, stop } = useAutoScroll(containerRef, targetDuration)

  // This is the on-stage view — keep the screen awake for its whole lifetime.
  useWakeLock(true)
  const [speedMode, setSpeedMode] = useState(false)

  useEffect(() => {
    if (!isScrolling) setSpeedMode(false)
  }, [isScrolling])

  // Stop scroll when the user swipes to a different song
  useEffect(() => {
    if (isScrolling) stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song.id])

  const currentIdx = navOrder.findIndex(e => e.id === song.id)
  const prevEntry = currentIdx > 0 ? navOrder[currentIdx - 1] : null
  const nextEntry = currentIdx < navOrder.length - 1 ? navOrder[currentIdx + 1] : null

  const goNext = useCallback(() => {
    if (!nextEntry) return
    const nextSong = loadSong(nextEntry.id)
    if (!nextSong) return
    selectSong(nextEntry.id)
    setSwipeDir('left')
    setSong(nextSong)
    setSections(nextSong.sections)
  }, [nextEntry, selectSong])

  const goPrev = useCallback(() => {
    if (!prevEntry) return
    const prevSong = loadSong(prevEntry.id)
    if (!prevSong) return
    selectSong(prevEntry.id)
    setSwipeDir('right')
    setSong(prevSong)
    setSections(prevSong.sections)
  }, [prevEntry, selectSong])

  const { onTouchStart, onTouchEnd } = useSwipeNavigation({
    onSwipeLeft: goNext,
    onSwipeRight: goPrev,
  })

  // Keyboard navigation: ArrowDown/Up scroll by section
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') { onClose(); return }
      if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); return }
      if (e.key === 'ArrowLeft')  { e.preventDefault(); goPrev(); return }
      const el = containerRef.current
      if (!el) return
      const sectionEls = el.querySelectorAll('[data-section]')
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        for (const s of sectionEls) {
          if (s.getBoundingClientRect().top > window.innerHeight / 2) {
            s.scrollIntoView({ behavior: 'smooth', block: 'start' })
            return
          }
        }
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        const arr = Array.from(sectionEls).reverse()
        for (const s of arr) {
          if (s.getBoundingClientRect().top < 0) {
            s.scrollIntoView({ behavior: 'smooth', block: 'start' })
            return
          }
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, goNext, goPrev])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={song.meta.title}
      className="fixed inset-0 z-50 bg-white dark:bg-gray-900 overflow-y-auto"
      ref={containerRef}
      onTouchStart={e => { e.stopPropagation(); onTouchStart(e) }}
      onTouchEnd={e => { e.stopPropagation(); onTouchEnd(e) }}
    >
      {/* Top controls */}
      <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-3
        bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
        <div>
          <span className="text-2xl font-bold">{song.meta.title}</span>
          {song.meta.artist && <span className="ml-3 text-gray-500">{song.meta.artist}</span>}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600"
        >
          ✕ Exit
        </button>
      </div>

      {lyricsOnly && (
        <div className="px-6 pt-3">
          <ChordsHiddenNotice onShowChords={onShowChords} />
        </div>
      )}

      {/* Chord diagram strip */}
      {!lyricsOnly && !hideChordDiagram && (
        <ChordStrip
          sections={sections}
          open={chordsOpen}
          onToggle={() => setChordsOpen(o => !o)}
        />
      )}

      {/* Song content — keyed so animation restarts on each song change */}
      <div
        key={song.id}
        className={`max-w-3xl mx-auto px-8 py-8
          ${swipeDir === 'left'  ? 'animate-slideFromRight' : ''}
          ${swipeDir === 'right' ? 'animate-slideFromLeft'  : ''}
        `}
        onAnimationEnd={() => setSwipeDir(null)}
      >
        <SongBody
          sections={sections}
          fontSize={22}
          performanceMode={true}
          lyricsOnly={lyricsOnly}
        />
      </div>

      {/* Auto-scroll controls */}
      <div className="fixed bottom-4 right-4 flex flex-col gap-2 z-60 pointer-events-auto items-center"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        {speedMode ? (
          <>
            <button
              type="button"
              onClick={() => setTargetDuration(targetDuration + 5)}
              disabled={targetDuration >= 600}
              className="w-16 h-16 flex items-center justify-center rounded-full
                bg-gray-500/25 dark:bg-white/15 text-gray-700 dark:text-gray-300
                text-3xl font-light leading-none select-none
                opacity-80 active:opacity-100 transition-opacity duration-150
                disabled:opacity-20 disabled:cursor-not-allowed"
              aria-label="Slower (increase scroll duration)"
            >+</button>
            <span className="text-sm text-gray-500 dark:text-gray-400 font-mono tabular-nums select-none">
              {formatDuration(targetDuration)}
            </span>
            <button
              type="button"
              onClick={() => setTargetDuration(targetDuration - 5)}
              disabled={targetDuration <= 30}
              className="w-16 h-16 flex items-center justify-center rounded-full
                bg-gray-500/25 dark:bg-white/15 text-gray-700 dark:text-gray-300
                text-3xl font-light leading-none select-none
                opacity-80 active:opacity-100 transition-opacity duration-150
                disabled:opacity-20 disabled:cursor-not-allowed"
              aria-label="Faster (decrease scroll duration)"
            >−</button>
            <button
              type="button"
              onClick={() => setSpeedMode(false)}
              className="mt-1 px-4 py-2 rounded-full
                bg-indigo-500/40 dark:bg-indigo-400/30
                text-gray-800 dark:text-gray-200 text-sm font-medium select-none
                opacity-80 active:opacity-100 transition-opacity duration-150"
              aria-label="Done adjusting speed"
            >Done</button>
          </>
        ) : (
          <>
            {isScrolling && (
              <button
                type="button"
                onClick={() => setSpeedMode(true)}
                className="w-11 h-7 flex items-center justify-center rounded-full
                  bg-gray-500/20 dark:bg-white/10
                  text-xs text-gray-500 dark:text-gray-400 font-mono tabular-nums select-none
                  opacity-60 active:opacity-100 transition-opacity duration-150"
                aria-label="Adjust scroll speed"
              >{formatDuration(targetDuration)}</button>
            )}
            <button
              type="button"
              onClick={isScrolling ? stop : () => { start(); setSpeedMode(true) }}
              className={`w-11 h-11 flex items-center justify-center rounded-full
                text-gray-700 dark:text-gray-300 text-sm leading-none select-none
                active:opacity-100 transition-opacity duration-150
                ${isScrolling
                  ? 'bg-indigo-500/50 dark:bg-indigo-400/40 opacity-80'
                  : 'bg-gray-500/30 dark:bg-white/20 opacity-50'
                }`}
              aria-label={isScrolling ? 'Stop auto-scroll' : 'Start auto-scroll'}
            >{isScrolling ? '⏹' : '▶'}</button>
          </>
        )}
      </div>
    </div>
  )
}
