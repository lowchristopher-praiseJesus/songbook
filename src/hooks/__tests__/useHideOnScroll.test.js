import { describe, it, expect, afterEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useHideOnScroll } from '../useHideOnScroll'

describe('useHideOnScroll', () => {
  afterEach(() => { document.body.innerHTML = '' })

  // An outer container (like <main>) holding the inner song scroller.
  // jsdom does no layout, so scroll geometry is set by hand.
  function makeTree({ scrollHeight = 2000, clientHeight = 600 } = {}) {
    const parent = document.createElement('div')
    const scroller = document.createElement('div')
    parent.appendChild(scroller)
    document.body.appendChild(parent)
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: scrollHeight })
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: clientHeight })
    return { ref: { current: parent }, scroller }
  }

  function scrollTo(el, top) {
    act(() => {
      el.scrollTop = top
      el.dispatchEvent(new Event('scroll'))
    })
  }

  it('is shown before any scrolling', () => {
    const { ref } = makeTree()
    const { result } = renderHook(() => useHideOnScroll(ref))
    expect(result.current).toBe(false)
  })

  it('hides when the reader scrolls down past the top of the song', () => {
    const { ref, scroller } = makeTree()
    const { result } = renderHook(() => useHideOnScroll(ref))
    scrollTo(scroller, 30)
    scrollTo(scroller, 120)
    expect(result.current).toBe(true)
  })

  it('hides during slow scrolling down, like auto-scroll moving a pixel at a time', () => {
    const { ref, scroller } = makeTree()
    const { result } = renderHook(() => useHideOnScroll(ref))
    for (let top = 0; top <= 120; top += 1) scrollTo(scroller, top)
    expect(result.current).toBe(true)
  })

  it('comes back during a slow scroll up', () => {
    const { ref, scroller } = makeTree()
    const { result } = renderHook(() => useHideOnScroll(ref))
    for (let top = 0; top <= 300; top += 2) scrollTo(scroller, top)
    expect(result.current).toBe(true)
    for (let top = 300; top >= 260; top -= 2) scrollTo(scroller, top)
    expect(result.current).toBe(false)
  })

  it('comes back when the reader drags up while auto-scroll keeps pushing down', () => {
    // On the phone: auto-scroll adds ~1px every frame while the finger pulls
    // the page up a few px per frame, so the direction flips every event.
    const { ref, scroller } = makeTree({ scrollHeight: 4000 })
    const { result } = renderHook(() => useHideOnScroll(ref))
    let top = 0
    for (; top <= 400; top += 1) scrollTo(scroller, top)
    expect(result.current).toBe(true)
    for (let i = 0; i < 10; i++) {
      top += 1; scrollTo(scroller, top) // auto-scroll tick
      top -= 5; scrollTo(scroller, top) // finger dragging up
    }
    expect(result.current).toBe(false)
  })

  it('keeps the revealed bar up long enough to tap while auto-scroll continues', () => {
    vi.useFakeTimers()
    try {
      const { ref, scroller } = makeTree({ scrollHeight: 4000 })
      const { result } = renderHook(() => useHideOnScroll(ref))
      let top = 0
      for (; top <= 400; top += 1) scrollTo(scroller, top)
      top -= 40; scrollTo(scroller, top) // reader scrolls up: bar returns
      expect(result.current).toBe(false)
      act(() => { vi.advanceTimersByTime(2000) })
      for (let i = 0; i < 40; i++) { top += 1; scrollTo(scroller, top) } // auto-scroll keeps going
      expect(result.current).toBe(false)
      act(() => { vi.advanceTimersByTime(3000) })
      for (let i = 0; i < 20; i++) { top += 1; scrollTo(scroller, top) }
      expect(result.current).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('stays hidden while auto-scroll keeps going after a brief upward nudge', () => {
    const { ref, scroller } = makeTree({ scrollHeight: 4000 })
    const { result } = renderHook(() => useHideOnScroll(ref))
    let top = 0
    for (; top <= 400; top += 1) scrollTo(scroller, top)
    top -= 4; scrollTo(scroller, top)
    for (let i = 0; i < 30; i++) { top += 1; scrollTo(scroller, top) }
    expect(result.current).toBe(true)
  })

  it('ignores a tiny wobble back up', () => {
    const { ref, scroller } = makeTree()
    const { result } = renderHook(() => useHideOnScroll(ref))
    scrollTo(scroller, 100)
    scrollTo(scroller, 300)
    scrollTo(scroller, 297)
    expect(result.current).toBe(true)
  })

  it('stays shown for small scrolls near the top', () => {
    const { ref, scroller } = makeTree()
    const { result } = renderHook(() => useHideOnScroll(ref))
    scrollTo(scroller, 20)
    expect(result.current).toBe(false)
  })

  it('comes back when the reader scrolls up', () => {
    const { ref, scroller } = makeTree()
    const { result } = renderHook(() => useHideOnScroll(ref))
    scrollTo(scroller, 300)
    scrollTo(scroller, 500)
    expect(result.current).toBe(true)
    scrollTo(scroller, 450)
    expect(result.current).toBe(false)
  })

  it('comes back at the end of the song', () => {
    const { ref, scroller } = makeTree({ scrollHeight: 2000, clientHeight: 600 })
    const { result } = renderHook(() => useHideOnScroll(ref))
    scrollTo(scroller, 300)
    scrollTo(scroller, 1000)
    expect(result.current).toBe(true)
    scrollTo(scroller, 1400) // 1400 + 600 = bottom
    expect(result.current).toBe(false)
  })

  it('stays shown while disabled (e.g. a settings panel is open)', () => {
    const { ref, scroller } = makeTree()
    const { result } = renderHook(() => useHideOnScroll(ref, { enabled: false }))
    scrollTo(scroller, 300)
    scrollTo(scroller, 800)
    expect(result.current).toBe(false)
  })

  it('shows again when the reset key changes (a new song)', () => {
    const { ref, scroller } = makeTree()
    const { result, rerender } = renderHook(({ key }) => useHideOnScroll(ref, { resetKey: key }), { initialProps: { key: 'a' } })
    scrollTo(scroller, 300)
    scrollTo(scroller, 800)
    expect(result.current).toBe(true)
    rerender({ key: 'b' })
    expect(result.current).toBe(false)
  })
})
