import { useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon, ArrowsPointingOutIcon, ArrowDownCircleIcon } from '@heroicons/react/24/outline'
import { formatDuration } from '../../lib/formatDuration'

const DURATION_MIN = 30
const DURATION_MAX = 600
const BPM_MIN = 30
const BPM_MAX = 300
const STEP = 5

// Height of the bar above the home-indicator inset. SongView reserves this
// much space under the song so the bar never covers the last line.
export const MOBILE_TOOLBAR_HEIGHT_PX = 72

function MetronomeIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M9 3h6l4 18H5L9 3z" />
      <path d="M12 16l5-9" />
      <path d="M7.5 14h9" />
    </svg>
  )
}

const toolBase = 'h-14 flex flex-col items-center justify-center gap-0.5 rounded-xl select-none transition-colors disabled:opacity-30 disabled:cursor-not-allowed'
const toolIdle = 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'
const toolActive = 'bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400'
const label = 'text-[11px] leading-none font-medium tabular-nums'

/**
 * Phone-only bottom bar for the song page: replaces the floating tool rail,
 * which covered lyrics and buttons on narrow screens. Every tool has a word
 * label; auto-scroll and the tempo flash open an explained settings panel
 * above the bar, and show their value on the button while running so the bar
 * never grows.
 */
export function MobileSongToolbar({
  hidden = false,
  showSongNav = false,
  hasPrev = false,
  hasNext = false,
  onPrev,
  onNext,
  isFit = false,
  onToggleFit,
  canDecreaseFont = true,
  canIncreaseFont = true,
  onDecreaseFont,
  onIncreaseFont,
  isScrolling = false,
  scrollDuration = 90,
  onScrollDurationChange,
  onStartScroll,
  onStopScroll,
  tempoOn = false,
  bpm = 120,
  onBpmChange,
  onToggleTempo,
  onPanelChange,
}) {
  const [panel, setPanel] = useState(null) // 'scroll' | 'tempo' | null

  function openPanel(next) {
    const value = panel === next ? null : next
    setPanel(value)
    onPanelChange?.(value !== null)
  }
  function closePanel() {
    setPanel(null)
    onPanelChange?.(false)
  }

  const isScrollPanel = panel === 'scroll'
  const panelConfig = isScrollPanel
    ? {
        title: 'Auto-scroll',
        desc: 'Scrolls through the whole song in the time you set. Scroll up to bring these tools back.',
        rowLabel: 'Song length',
        value: formatDuration(scrollDuration),
        downLabel: 'Shorter',
        upLabel: 'Longer',
        canDown: scrollDuration > DURATION_MIN,
        canUp: scrollDuration < DURATION_MAX,
        onDown: () => onScrollDurationChange?.(Math.max(DURATION_MIN, scrollDuration - STEP)),
        onUp: () => onScrollDurationChange?.(Math.min(DURATION_MAX, scrollDuration + STEP)),
        toggleLabel: isScrolling ? 'Stop scrolling' : 'Start scrolling',
        onToggle: () => { if (isScrolling) onStopScroll?.(); else onStartScroll?.(); closePanel() },
      }
    : {
        title: 'Tempo flash',
        desc: 'Flashes the top of the screen on every beat so you can keep time. It makes no sound.',
        rowLabel: 'Beats per minute',
        value: `${bpm} BPM`,
        downLabel: 'Slower',
        upLabel: 'Faster',
        canDown: bpm > BPM_MIN,
        canUp: bpm < BPM_MAX,
        onDown: () => onBpmChange?.(Math.max(BPM_MIN, bpm - STEP)),
        onUp: () => onBpmChange?.(Math.min(BPM_MAX, bpm + STEP)),
        toggleLabel: tempoOn ? 'Stop flash' : 'Start flash',
        onToggle: () => { onToggleTempo?.(); closePanel() },
      }

  const stepper = 'w-11 h-11 flex items-center justify-center rounded-xl border border-gray-300 dark:border-gray-600 text-xl text-gray-700 dark:text-gray-200 disabled:opacity-30 disabled:cursor-not-allowed'

  return (
    <>
      {panel && !hidden && (
        <div
          role="dialog"
          aria-label={panelConfig.title}
          className="fixed left-3 right-3 z-30 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-xl p-4"
          style={{ bottom: `calc(${MOBILE_TOOLBAR_HEIGHT_PX + 8}px + env(safe-area-inset-bottom, 0px))` }}
          onKeyDown={(e) => { if (e.key === 'Escape') closePanel() }}
        >
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">{panelConfig.title}</h2>
          <p className="mt-1 text-sm leading-snug text-gray-600 dark:text-gray-300">{panelConfig.desc}</p>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm text-gray-700 dark:text-gray-200">{panelConfig.rowLabel}</span>
            <div className="flex items-center gap-2">
              <button type="button" className={stepper} onClick={panelConfig.onDown} disabled={!panelConfig.canDown} aria-label={panelConfig.downLabel}>−</button>
              <span className="min-w-[4.5rem] text-center text-base font-semibold tabular-nums text-gray-900 dark:text-gray-100">{panelConfig.value}</span>
              <button type="button" className={stepper} onClick={panelConfig.onUp} disabled={!panelConfig.canUp} aria-label={panelConfig.upLabel}>+</button>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={panelConfig.onToggle} className="flex-1 h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
              {panelConfig.toggleLabel}
            </button>
            <button type="button" onClick={closePanel} className="flex-1 h-11 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-sm font-medium">
              Done
            </button>
          </div>
        </div>
      )}

      <nav
        aria-label="Song tools"
        aria-hidden={hidden ? 'true' : undefined}
        inert={hidden}
        className={`fixed inset-x-0 bottom-0 z-30 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700
          shadow-[0_-4px_16px_rgba(17,24,39,0.06)] transition-transform duration-200 ease-out motion-reduce:transition-none
          ${hidden ? 'translate-y-[110%]' : 'translate-y-0'}`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="flex items-center justify-between px-1.5 pt-1.5 pb-2" style={{ height: `${MOBILE_TOOLBAR_HEIGHT_PX}px` }}>
          {showSongNav && (
            <button type="button" onClick={onPrev} disabled={!hasPrev} aria-label="Previous song" className={`min-w-[52px] ${toolBase} ${toolIdle}`}>
              <ChevronLeftIcon className="w-5 h-5" aria-hidden="true" />
              <span className={label}>Prev</span>
            </button>
          )}

          <button type="button" onClick={onToggleFit} aria-pressed={isFit ? 'true' : 'false'} aria-label="Fit song to screen" className={`min-w-[56px] ${toolBase} ${isFit ? toolActive : toolIdle}`}>
            <ArrowsPointingOutIcon className="w-5 h-5" aria-hidden="true" />
            <span className={label}>Fit</span>
          </button>

          <div className="flex flex-col items-center gap-0.5">
            <div className="flex gap-1">
              <button type="button" onClick={onDecreaseFont} disabled={!canDecreaseFont} aria-label="Smaller text"
                className="w-11 h-9 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-[13px] font-semibold disabled:opacity-30 disabled:cursor-not-allowed">A−</button>
              <button type="button" onClick={onIncreaseFont} disabled={!canIncreaseFont} aria-label="Bigger text"
                className="w-11 h-9 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-[17px] font-semibold disabled:opacity-30 disabled:cursor-not-allowed">A+</button>
            </div>
            <span className={`${label} text-gray-600 dark:text-gray-300`}>Text size</span>
          </div>

          <button type="button" onClick={() => openPanel('scroll')} aria-label="Auto-scroll settings" aria-expanded={isScrollPanel ? 'true' : 'false'}
            className={`min-w-[60px] ${toolBase} ${isScrolling || isScrollPanel ? toolActive : toolIdle}`}>
            <ArrowDownCircleIcon className="w-5 h-5" aria-hidden="true" />
            <span className={label}>{isScrolling ? formatDuration(scrollDuration) : 'Scroll'}</span>
          </button>

          <button type="button" onClick={() => openPanel('tempo')} aria-label="Tempo flash settings" aria-expanded={panel === 'tempo' ? 'true' : 'false'}
            className={`min-w-[60px] ${toolBase} ${tempoOn || panel === 'tempo' ? toolActive : toolIdle}`}>
            <MetronomeIcon className="w-5 h-5" />
            <span className={label}>{tempoOn ? `${bpm} bpm` : 'Tempo'}</span>
          </button>

          {showSongNav && (
            <button type="button" onClick={onNext} disabled={!hasNext} aria-label="Next song" className={`min-w-[52px] ${toolBase} ${toolIdle}`}>
              <ChevronRightIcon className="w-5 h-5" aria-hidden="true" />
              <span className={label}>Next</span>
            </button>
          )}
        </div>
      </nav>
    </>
  )
}
