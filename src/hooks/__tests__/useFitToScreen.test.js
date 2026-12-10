import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useFitToScreen } from '../useFitToScreen'

function makeContainerRef(clientHeight = 400, clientWidth = 900) {
  return { current: { clientHeight, clientWidth, scrollTop: 0, getBoundingClientRect: () => ({ top: 0 }) } }
}

function makeBodyRef(offsetTop = 80) {
  return { current: { getBoundingClientRect: () => ({ top: offsetTop }) } }
}

// Creates a mock shadow element whose getBoundingClientRect height reports fitting or not
function makeShadowEl({ fits = true } = {}) {
  const el = {
    style: {
      columnCount: 1,
      height: '',
      setProperty: vi.fn(),
    },
    getBoundingClientRect: () => ({ height: fits ? 0 : 9999 }),
  }
  return el
}

// A mock shadow whose reported height depends on the currently-set --fit-fs value,
// so tests can simulate "this exact font size fits at N columns" scenarios.
function makeFontAwareShadowEl({ fitsBelow } = { fitsBelow: 20 }) {
  let currentFont = 16
  const el = {
    style: {
      columnCount: 1,
      height: '',
      setProperty: vi.fn((prop, value) => {
        if (prop === '--fit-fs') currentFont = parseInt(value, 10)
      }),
    },
    getBoundingClientRect: () => ({ height: currentFont <= fitsBelow ? 0 : 9999 }),
  }
  return el
}

// A shadow that never fits a single page (height always 9999), and reports a
// width implying `totalColumns` columns once switched into pagination-measurement
// mode (columnCount cleared to '' and columnWidth set to a px string).
function makePaginatingShadowEl({ totalColumns = 7 } = {}) {
  const el = {
    style: {
      columnCount: 1,
      columnWidth: '',
      columnGap: '',
      columnFill: '',
      width: '',
      height: '',
      setProperty: vi.fn(),
    },
    getBoundingClientRect: () => {
      if (typeof el.style.columnCount === 'number') return { height: 9999, width: 0 }
      const colWidth = parseFloat(el.style.columnWidth) || 0
      return { height: 9999, width: totalColumns * (colWidth + 32) }
    },
    // Simulates a real browser's scrollWidth in pagination-measurement mode:
    // with the box constrained to one column (width:colWidth) and column-fill:auto
    // + fixed height, all content overflows and scrollWidth reports the full
    // N-column content width = N*colWidth + (N-1)*gap. (getBoundingClientRect width
    // is not used by measurePagination anymore — it reads scrollWidth — but kept
    // for the single-page fit-search path.)
    get scrollWidth() {
      if (typeof el.style.columnCount === 'number') return 0
      const colWidth = parseFloat(el.style.columnWidth) || 0
      return totalColumns * colWidth + (totalColumns - 1) * 32
    },
  }
  return el
}

async function flushRaf() {
  await act(async () => {
    await new Promise(resolve => requestAnimationFrame(resolve))
    await new Promise(resolve => requestAnimationFrame(resolve))
  })
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', vi.fn(() => ({
    observe: vi.fn(),
    disconnect: vi.fn(),
  })))
})

afterEach(() => vi.unstubAllGlobals())

describe('useFitToScreen', () => {
  it('returns null values when disabled', () => {
    const { result } = renderHook(() =>
      useFitToScreen({
        enabled: false,
        containerRef: makeContainerRef(),
        bodyRef: makeBodyRef(),
        lyricsOnly: false,
        minFontSize: 20,
      })
    )
    expect(result.current.fitFontSize).toBeNull()
    expect(result.current.fitColumns).toBeNull()
  })

  it('exposes a shadowRef', () => {
    const { result } = renderHook(() =>
      useFitToScreen({
        enabled: false,
        containerRef: makeContainerRef(),
        bodyRef: makeBodyRef(),
        lyricsOnly: false,
        minFontSize: 20,
      })
    )
    expect(result.current.shadowRef).toBeDefined()
  })

  it('returns fitFontSize and fitColumns when enabled and shadow fits at 1 column', () => {
    const containerRef = makeContainerRef()
    const bodyRef = makeBodyRef()

    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize: 20 }),
      { initialProps: { enabled: false } }
    )

    // Populate the shadow ref before enabling
    result.current.shadowRef.current = makeShadowEl({ fits: true })

    act(() => rerender({ enabled: true }))

    expect(result.current.fitFontSize).toBeGreaterThan(0)
    expect(result.current.fitColumns).toBe(1)
  })

  it('resets to null when disabled after being enabled', () => {
    const containerRef = makeContainerRef()
    const bodyRef = makeBodyRef()

    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize: 20 }),
      { initialProps: { enabled: false } }
    )

    result.current.shadowRef.current = makeShadowEl({ fits: true })
    act(() => rerender({ enabled: true }))
    act(() => rerender({ enabled: false }))

    expect(result.current.fitFontSize).toBeNull()
    expect(result.current.fitColumns).toBeNull()
  })

  it('enters paginated mode with totalPages when nothing fits within 3 columns at 20px', () => {
    const containerRef = makeContainerRef()
    const bodyRef = makeBodyRef()

    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize: 20 }),
      { initialProps: { enabled: false } }
    )

    result.current.shadowRef.current = makePaginatingShadowEl({ totalColumns: 7 })
    act(() => rerender({ enabled: true }))

    expect(result.current.fitFontSize).toBe(20)
    expect(result.current.fitColumns).toBe(3)
    expect(result.current.paginated).toBe(true)
    expect(result.current.totalColumns).toBe(7)
    expect(result.current.totalPages).toBe(3) // ceil(7 / 3)
  })

  // The lyrics body sits inside SongList's `px-4` wrapper, so it is 32px
  // narrower than the scroll container. Sizing the 3-column page from the
  // container's width made the page overhang the right edge by 16px, and the
  // container's overflow-x:hidden cut the last 1-2 characters off the third
  // column on phones. The page must be sized from the body's own width.
  it('sizes paginated columns from the body width, not the wider container', () => {
    const containerRef = makeContainerRef(400, 900)
    const bodyRef = { current: { clientWidth: 868, getBoundingClientRect: () => ({ top: 80 }) } }

    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize: 20 }),
      { initialProps: { enabled: false } }
    )

    result.current.shadowRef.current = makePaginatingShadowEl({ totalColumns: 7 })
    act(() => rerender({ enabled: true }))

    expect(result.current.paginated).toBe(true)
    // (868 - 2 gaps * 32) / 3 = 268 → page width 3*268 + 2*32 = 868
    expect(result.current.pageColWidth).toBe(268)
  })

  // On phones the font-size buttons float in the bottom-right corner; the
  // lyrics must stop above them instead of running underneath.
  it('keeps bottomReservePx clear at the bottom of the paginated flow', () => {
    const containerRef = makeContainerRef(400) // body top 80 → 320px available
    const bodyRef = makeBodyRef(80)

    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize: 20, bottomReservePx: 60 }),
      { initialProps: { enabled: false } }
    )

    result.current.shadowRef.current = makePaginatingShadowEl({ totalColumns: 7 })
    act(() => rerender({ enabled: true }))

    // 320 - 60 reserve - 32 py-4 padding
    expect(result.current.fitAvailableHeight).toBe(228)
  })

  // SongBody's paginated branch wraps the fixed-height column flow in a `py-4`
  // div (16px top + 16px bottom). The flow box therefore starts 16px below the
  // bodyRef top that getAvailableHeight measures from, so a flow as tall as the
  // full available height overhangs the screen bottom by 16px and clips the
  // last line of any column that reaches it (seen on iPad landscape: V1's last
  // line of "Great Is The Lord" cut off). The flow height — both what's measured
  // and what's reported for rendering — must exclude that padding.
  it('sizes the paginated flow to the available height minus SongBody\'s py-4 padding', () => {
    const containerRef = makeContainerRef(400) // body top 80 → 320px available
    const bodyRef = makeBodyRef(80)

    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize: 20 }),
      { initialProps: { enabled: false } }
    )

    const shadow = makePaginatingShadowEl({ totalColumns: 7 })
    let heightAtMeasure = null
    const desc = Object.getOwnPropertyDescriptor(shadow, 'scrollWidth')
    Object.defineProperty(shadow, 'scrollWidth', {
      get() { heightAtMeasure = shadow.style.height; return desc.get.call(shadow) },
    })
    result.current.shadowRef.current = shadow
    act(() => rerender({ enabled: true }))

    expect(result.current.paginated).toBe(true)
    expect(result.current.fitAvailableHeight).toBe(288)
    expect(heightAtMeasure).toBe('288px')
  })

  it('reports paginated:false and totalPages:1 for a normal single-page fit', () => {
    const containerRef = makeContainerRef()
    const bodyRef = makeBodyRef()

    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize: 20 }),
      { initialProps: { enabled: false } }
    )

    result.current.shadowRef.current = makeShadowEl({ fits: true })
    act(() => rerender({ enabled: true }))

    expect(result.current.paginated).toBe(false)
    expect(result.current.totalPages).toBe(1)
  })

  it('increaseFontSize keeps working (still allowed) while paginated', async () => {
    const containerRef = makeContainerRef()
    const bodyRef = makeBodyRef()

    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize: 20 }),
      { initialProps: { enabled: false } }
    )

    result.current.shadowRef.current = makePaginatingShadowEl({ totalColumns: 7 })
    act(() => rerender({ enabled: true }))
    await flushRaf()

    expect(result.current.paginated).toBe(true)
    expect(result.current.canIncrease).toBe(true)

    act(() => result.current.increaseFontSize())
    expect(result.current.fitFontSize).toBe(22)
    expect(result.current.paginated).toBe(true)
  })

  it('sets up a ResizeObserver on the container when enabled', () => {
    const containerRef = makeContainerRef()
    const bodyRef = makeBodyRef()
    const observeSpy = vi.fn()
    vi.stubGlobal('ResizeObserver', vi.fn(() => ({ observe: observeSpy, disconnect: vi.fn() })))

    renderHook(() =>
      useFitToScreen({ enabled: true, containerRef, bodyRef, lyricsOnly: false, minFontSize: 20 })
    )

    expect(observeSpy).toHaveBeenCalledWith(containerRef.current)
  })

  it('disconnects ResizeObserver on cleanup', () => {
    const containerRef = makeContainerRef()
    const bodyRef = makeBodyRef()
    const disconnectSpy = vi.fn()
    vi.stubGlobal('ResizeObserver', vi.fn(() => ({ observe: vi.fn(), disconnect: disconnectSpy })))

    const { unmount } = renderHook(() =>
      useFitToScreen({ enabled: true, containerRef, bodyRef, lyricsOnly: false, minFontSize: 20 })
    )

    unmount()
    expect(disconnectSpy).toHaveBeenCalled()
  })

  it('self-corrects a transitional first-pass measurement via double rAF', async () => {
    const containerRef = makeContainerRef()
    const bodyRef = makeBodyRef()

    // First synchronous measurement reports "doesn't fit" (transitional layout);
    // by the time the rAF-deferred re-measure runs, geometry has "settled" and
    // fits. `heightAutoCount` increments every time `style.height` is reset to
    // 'auto' — once at the top of each `measureAuto` call, plus once more when
    // a failed single-page search restores the shadow after a pagination
    // measurement. So during the first `measureAuto` call the single-page
    // search itself always sees a low (pre-increment) count and reports
    // "doesn't fit" (triggering the pagination fallback), and by the time the
    // rAF-deferred second call's single-page search runs, the count has
    // already crossed the threshold, so every check reports "fits" and it
    // resolves at cols=1.
    let heightAutoCount = 0
    let col = 1
    const shadow = {
      style: {
        columnWidth: '', columnGap: '', columnFill: '', width: '',
        setProperty: vi.fn(),
        get columnCount() { return col },
        set columnCount(v) { col = v },
        get height() { return this._h },
        set height(v) { this._h = v; if (v === 'auto') heightAutoCount += 1 },
      },
      getBoundingClientRect: () => {
        const fits = heightAutoCount > 1
        if (typeof shadow.style.columnCount === 'number') {
          return { height: fits ? 0 : 9999, width: 0 }
        }
        const colWidth = parseFloat(shadow.style.columnWidth) || 0
        return { height: fits ? 0 : 9999, width: 5 * (colWidth + 32) }
      },
      // measurePagination reads scrollWidth (not getBoundingClientRect width);
      // report 5 columns' worth of full content width so the first, unsettled
      // pass produces paginated:true.
      get scrollWidth() {
        if (typeof shadow.style.columnCount === 'number') return 0
        const colWidth = parseFloat(shadow.style.columnWidth) || 0
        return 5 * colWidth + 4 * 32
      },
    }

    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize: 20 }),
      { initialProps: { enabled: false } }
    )
    result.current.shadowRef.current = shadow

    act(() => rerender({ enabled: true }))
    expect(result.current.fitFontSize).toBe(20)
    expect(result.current.paginated).toBe(true)
    // The synchronous first pass is reported as not yet settled — consumers
    // that care about the double-rAF correction window (e.g. MainContent's
    // page-navigation logic) rely on this to distinguish "still settling"
    // from a genuine later update.
    expect(result.current.settled).toBe(false)

    await flushRaf()

    expect(result.current.paginated).toBe(false)
    expect(result.current.fitFontSize).toBeGreaterThan(20)
    expect(result.current.fitColumns).toBe(1)
    // Once the rAF-deferred correction pass has run, the result is settled.
    expect(result.current.settled).toBe(true)
  })

  it('measuredSongId echoes the songId the current state was measured for, and updates when songId changes', async () => {
    const containerRef = makeContainerRef()
    const bodyRef = makeBodyRef()

    const { result, rerender } = renderHook(
      ({ enabled, songId }) =>
        useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, songId, minFontSize: 20 }),
      { initialProps: { enabled: false, songId: 'song-a' } }
    )
    result.current.shadowRef.current = makeShadowEl({ fits: true })

    act(() => rerender({ enabled: true, songId: 'song-a' }))
    // Even the unsettled synchronous first pass tags its result with the
    // songId it was actually measured for.
    expect(result.current.measuredSongId).toBe('song-a')
    expect(result.current.settled).toBe(false)

    await flushRaf()
    expect(result.current.measuredSongId).toBe('song-a')
    expect(result.current.settled).toBe(true)

    // Switching songId re-triggers the layout effect's re-measure; the
    // unsettled first pass for the new song already reports the new songId
    // (never the previous song's), and the settled pass keeps reporting it.
    act(() => rerender({ enabled: true, songId: 'song-b' }))
    expect(result.current.measuredSongId).toBe('song-b')

    await flushRaf()
    expect(result.current.measuredSongId).toBe('song-b')
    expect(result.current.settled).toBe(true)
  })

  it('uses a non-default minFontSize as the pagination-fallback floor', () => {
    const containerRef = makeContainerRef()
    const bodyRef = makeBodyRef()

    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize: 14 }),
      { initialProps: { enabled: false } }
    )

    result.current.shadowRef.current = makePaginatingShadowEl({ totalColumns: 7 })
    act(() => rerender({ enabled: true }))

    // With nothing fitting at any column count, the pagination fallback pins
    // fitFontSize at minFontSize (14), not the old hardcoded 20.
    expect(result.current.fitFontSize).toBe(14)
    expect(result.current.paginated).toBe(true)
  })

  it('re-runs auto-fit when minFontSize changes while already enabled', async () => {
    const containerRef = makeContainerRef()
    const bodyRef = makeBodyRef()

    const { result, rerender } = renderHook(
      ({ enabled, minFontSize }) =>
        useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize }),
      { initialProps: { enabled: false, minFontSize: 20 } }
    )

    result.current.shadowRef.current = makePaginatingShadowEl({ totalColumns: 7 })
    act(() => rerender({ enabled: true, minFontSize: 20 }))
    await flushRaf()
    expect(result.current.fitFontSize).toBe(20)

    // Changing minFontSize while already enabled must re-trigger the
    // measurement effect (it's in the effect's dependency array), landing
    // the pagination-fallback font on the new floor.
    act(() => rerender({ enabled: true, minFontSize: 15 }))
    await flushRaf()
    expect(result.current.fitFontSize).toBe(15)
  })

  it('clamps an out-of-range minFontSize into [8, MAX_FONT] before using it', () => {
    const containerRef = makeContainerRef()
    const bodyRef = makeBodyRef()

    const { result, rerender } = renderHook(
      ({ enabled }) =>
        useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize: 999 }),
      { initialProps: { enabled: false } }
    )

    result.current.shadowRef.current = makePaginatingShadowEl({ totalColumns: 7 })
    act(() => rerender({ enabled: true }))

    // 999 must be clamped down to MAX_FONT (28), not passed through raw —
    // an unclamped 999 would make the binary search's `lo` (999) exceed
    // `hi` (MAX_FONT, 28), which would never find a fit and could produce
    // NaN/undefined results instead of a sane pagination-fallback value.
    expect(result.current.fitFontSize).toBe(28)
  })

  describe('manual font-size override', () => {
    function setup({ fitsBelow = 20 } = {}) {
      const containerRef = makeContainerRef()
      const bodyRef = makeBodyRef()
      const { result, rerender } = renderHook(
        ({ enabled }) =>
          useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize: 20 }),
        { initialProps: { enabled: false } }
      )
      result.current.shadowRef.current = makeFontAwareShadowEl({ fitsBelow })
      act(() => rerender({ enabled: true }))
      return { result, rerender }
    }

    it('increaseFontSize bumps the font and re-derives columns for it', async () => {
      const { result } = setup({ fitsBelow: 30 }) // everything fits at 1 column initially
      await flushRaf()
      const before = result.current.fitFontSize
      act(() => result.current.increaseFontSize())
      expect(result.current.fitFontSize).toBe(Math.min(before + 2, 28))
      expect(result.current.fitColumns).toBe(1)
    })

    it('increaseFontSize reports settled:true immediately (never part of the initial settling window)', async () => {
      const { result } = setup({ fitsBelow: 30 })
      await flushRaf()
      expect(result.current.settled).toBe(true)
      act(() => result.current.increaseFontSize())
      expect(result.current.settled).toBe(true)
    })

    it('decreaseFontSize lowers the font and re-derives columns for it', async () => {
      const { result } = setup({ fitsBelow: 30 })
      await flushRaf()
      const before = result.current.fitFontSize
      act(() => result.current.decreaseFontSize())
      expect(result.current.fitFontSize).toBe(before - 2)
    })

    it('decreaseFontSize reports settled:true immediately (never part of the initial settling window)', async () => {
      const { result } = setup({ fitsBelow: 30 })
      await flushRaf()
      expect(result.current.settled).toBe(true)
      act(() => result.current.decreaseFontSize())
      expect(result.current.settled).toBe(true)
    })

    it('canIncrease is false once the font is at MAX_FONT', async () => {
      const { result } = setup({ fitsBelow: 30 })
      await flushRaf()
      // Keep increasing until we hit the ceiling
      for (let i = 0; i < 20 && result.current.canIncrease; i++) {
        act(() => result.current.increaseFontSize())
      }
      expect(result.current.fitFontSize).toBe(28)
      expect(result.current.canIncrease).toBe(false)
    })

    it('canDecrease is false once the font is at MIN_FONT', async () => {
      const { result } = setup({ fitsBelow: 30 })
      await flushRaf()
      for (let i = 0; i < 20 && result.current.canDecrease; i++) {
        act(() => result.current.decreaseFontSize())
      }
      expect(result.current.fitFontSize).toBe(20)
      expect(result.current.canDecrease).toBe(false)
    })

    it('increaseFontSize does not throw and leaves state unchanged when shadowRef.current is transiently null during a pagination fallback', async () => {
      // Only fonts <= 20 fit at any column count, so the initial auto-fit lands
      // exactly at MIN_FONT/1-column (not yet paginated) with canIncrease still
      // true. If the shadow ref then goes transiently null (e.g. the shadow DOM
      // node unmounts/remounts) right as the user taps "+", `resultForFont`'s
      // single-page search reports null (shadow missing, not "found a fit"),
      // falls through to `measurePagination`, which also reports null for the
      // same reason — this must not crash on a null dereference, and the state
      // should be left unchanged (matching the pre-existing "nothing fits"
      // guard behavior).
      const { result } = setup({ fitsBelow: 20 })
      await flushRaf()
      const before = { ...result.current }
      expect(before.canIncrease).toBe(true)

      result.current.shadowRef.current = null

      expect(() => act(() => result.current.increaseFontSize())).not.toThrow()
      expect(result.current.fitFontSize).toBe(before.fitFontSize)
      expect(result.current.fitColumns).toBe(before.fitColumns)
      expect(result.current.paginated).toBe(before.paginated)
      expect(result.current.totalPages).toBe(before.totalPages)
    })

    it('decreaseFontSize does not throw and leaves state unchanged when shadowRef.current is transiently null during a pagination fallback', async () => {
      // Everything fits, so the auto-fit search lands at MAX_FONT (28) with
      // canDecrease already true.
      const { result } = setup({ fitsBelow: 30 })
      await flushRaf()
      const before = { ...result.current }
      expect(before.canDecrease).toBe(true)

      result.current.shadowRef.current = null

      expect(() => act(() => result.current.decreaseFontSize())).not.toThrow()
      expect(result.current.fitFontSize).toBe(before.fitFontSize)
      expect(result.current.fitColumns).toBe(before.fitColumns)
      expect(result.current.paginated).toBe(before.paginated)
      expect(result.current.totalPages).toBe(before.totalPages)
    })

    it('resize while in manual mode re-derives columns for the pinned font instead of re-running full auto search', async () => {
      const containerRef = makeContainerRef()
      const bodyRef = makeBodyRef()
      let resizeCallback = null
      vi.stubGlobal('ResizeObserver', vi.fn((cb) => {
        resizeCallback = cb
        return { observe: vi.fn(), disconnect: vi.fn() }
      }))

      const { result, rerender } = renderHook(
        ({ enabled }) =>
          useFitToScreen({ enabled, containerRef, bodyRef, lyricsOnly: false, minFontSize: 20 }),
        { initialProps: { enabled: false } }
      )
      result.current.shadowRef.current = makeFontAwareShadowEl({ fitsBelow: 30 })
      act(() => rerender({ enabled: true }))
      await flushRaf()

      act(() => result.current.increaseFontSize())
      const pinnedFont = result.current.fitFontSize

      act(() => resizeCallback())
      // Advance past the debounce delay (real timers are used in this suite)
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 150))
      })

      expect(result.current.fitFontSize).toBe(pinnedFont)
      // A resize-triggered manual-mode update is never part of the initial
      // settling window, so it reports settled:true immediately.
      expect(result.current.settled).toBe(true)
    })
  })
})
