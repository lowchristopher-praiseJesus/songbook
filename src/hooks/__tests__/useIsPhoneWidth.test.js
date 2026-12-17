import { describe, it, expect, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useIsPhoneWidth } from '../useIsPhoneWidth'

describe('useIsPhoneWidth', () => {
  const original = window.innerWidth
  afterEach(() => { window.innerWidth = original })

  function setWidth(w) {
    act(() => {
      window.innerWidth = w
      window.dispatchEvent(new Event('resize'))
    })
  }

  it('is true below the 768px breakpoint the app uses for phones', () => {
    window.innerWidth = 393
    const { result } = renderHook(() => useIsPhoneWidth())
    expect(result.current).toBe(true)
  })

  it('is false at tablet width and up', () => {
    window.innerWidth = 768
    const { result } = renderHook(() => useIsPhoneWidth())
    expect(result.current).toBe(false)
  })

  it('follows the window when it is resized or rotated', () => {
    window.innerWidth = 1024
    const { result } = renderHook(() => useIsPhoneWidth())
    setWidth(400)
    expect(result.current).toBe(true)
    setWidth(900)
    expect(result.current).toBe(false)
  })
})
