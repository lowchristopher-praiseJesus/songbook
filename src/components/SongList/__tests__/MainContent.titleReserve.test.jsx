import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { MainContent } from '../MainContent'
import { useAnnotationStore } from '../../../store/annotationStore'

// Stub every store/hook dependency MainContent uses
vi.mock('../../../store/libraryStore', () => ({
  useLibraryStore: vi.fn(selector =>
    selector({
      activeSong: {
        id: 'song-1',
        meta: { title: 'Test', keyIndex: 0, annotation: 'Start soft' },
        sections: [],
      },
      activeSongId: 'song-1',
      index: [],
      collections: [],
      selectSong: vi.fn(),
      editingSongId: null,
      setEditingSongId: vi.fn(),
      viewMode: 'all',
    })
  ),
}))

vi.mock('../../../hooks/useDropZone', () => ({
  useDropZone: vi.fn(() => ({ isDragging: false, onDragOver: vi.fn(), onDragLeave: vi.fn(), onDrop: vi.fn() })),
}))

vi.mock('../../../hooks/useFileImport', () => ({
  useFileImport: vi.fn(() => ({ importFiles: vi.fn() })),
}))

vi.mock('../../../hooks/useSwipeNavigation', () => ({
  useSwipeNavigation: vi.fn(() => ({ onTouchStart: vi.fn(), onTouchEnd: vi.fn() })),
}))

vi.mock('../../../lib/collectionUtils', () => ({
  buildNavOrder: vi.fn(() => []),
}))

vi.mock('../../../hooks/useScrollSettings', () => ({
  useScrollSettings: vi.fn(() => ({ targetDuration: 90, setTargetDuration: vi.fn() })),
}))

vi.mock('../../../hooks/useAutoScroll', () => ({
  useAutoScroll: vi.fn(() => ({ isScrolling: false, start: vi.fn(), stop: vi.fn() })),
}))

vi.mock('../../../hooks/useFitToScreen', () => ({
  useFitToScreen: vi.fn(() => ({
    fitFontSize: 18, fitColumns: 2, shadowRef: { current: null },
    canIncrease: true, canDecrease: true, increaseFontSize: vi.fn(), decreaseFontSize: vi.fn(),
  })),
}))

vi.mock('../SongView', () => ({
  SongView: vi.fn(() => <div data-testid="song-view" />),
}))

vi.mock('../PerformanceMode/PerformanceModal', () => ({
  PerformanceModal: vi.fn(() => null),
}))
import { useMaximizeSettingsStore } from '../../../store/maximizeSettingsStore'
import { useFitToScreen } from '../../../hooks/useFitToScreen'

function renderMaximized() {
  render(<MainContent onAddToast={vi.fn()} fontSize={16} onFontSizeChange={vi.fn()} lyricsOnly={false} onImportSuccess={vi.fn()} />)
  fireEvent.click(screen.getByLabelText('Fit song to screen'))
}

// In Maximize mode the control buttons float over the top-right corner, and
// long song titles used to run underneath them and get hidden.
describe('MainContent maximize title reserve', () => {
  let offsetWidthDesc

  beforeEach(() => {
    localStorage.clear()
    useMaximizeSettingsStore.setState({ showSongNote: true, titleReservePx: 0 })
    useAnnotationStore.setState({ baseline: null })
    vi.stubGlobal('ResizeObserver', vi.fn(() => ({ observe: vi.fn(), disconnect: vi.fn() })))
    // jsdom does no layout: give the top-right control group a real width.
    offsetWidthDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get() { return this.dataset?.testid === 'maximize-controls' ? 124 : 0 },
    })
  })

  afterEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidthDesc)
    vi.unstubAllGlobals()
  })

  it('reserves the control group width plus an 8px gap beside the title', () => {
    renderMaximized()
    const overlay = screen.getByTestId('maximize-overlay')
    expect(overlay.style.getPropertyValue('--max-title-reserve')).toBe('132px')
    expect(useMaximizeSettingsStore.getState().titleReservePx).toBe(132)
  })

  it('re-fits the lyrics when the reserve changes the title height', () => {
    renderMaximized()
    expect(useFitToScreen.mock.calls.at(-1)[0].titleReservePx).toBe(132)
  })

  it('moves the font size buttons to the bottom-right corner on phones', () => {
    renderMaximized()
    const pill = screen.getByLabelText('Increase font size').parentElement
    expect(pill.className).toMatch(/\bmax-md:fixed\b/)
    expect(pill.className).toMatch(/\bmax-md:right-4\b/)
    expect(screen.getByTestId('maximize-controls').contains(pill)).toBe(true)
  })
})

describe('MainContent maximize bottom reserve for the phone font buttons', () => {
  beforeEach(() => {
    localStorage.clear()
    useMaximizeSettingsStore.setState({ showSongNote: true, titleReservePx: 0 })
    useAnnotationStore.setState({ baseline: null })
    vi.stubGlobal('ResizeObserver', vi.fn(() => ({ observe: vi.fn(), disconnect: vi.fn() })))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('reserves room below the lyrics while the font buttons float at the bottom', () => {
    const isPill = el => el.dataset?.testid === 'maximize-font-controls'
    const realGCS = window.getComputedStyle
    vi.spyOn(window, 'getComputedStyle').mockImplementation(el =>
      isPill(el) ? { ...realGCS(el), position: 'fixed' } : realGCS(el))
    const realRect = HTMLElement.prototype.getBoundingClientRect
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
      if (isPill(this)) return { top: 660, bottom: 702, left: 0, right: 0, width: 0, height: 42 }
      if (this.dataset?.testid === 'maximize-overlay') return { top: 0, bottom: 720, left: 0, right: 0, width: 0, height: 720 }
      return realRect.call(this)
    })
    renderMaximized()
    // overlay bottom 720 - pill top 660 + 8px gap
    expect(useFitToScreen.mock.calls.at(-1)[0].bottomReservePx).toBe(68)
  })

  it('reserves nothing when the font buttons sit in the top bar (tablet/desktop)', () => {
    renderMaximized()
    expect(useFitToScreen.mock.calls.at(-1)[0].bottomReservePx).toBe(0)
  })
})
