import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'

vi.mock('../../lib/shareApi', () => ({ checkShareVersion: vi.fn() }))
import { checkShareVersion } from '../../lib/shareApi'
import { useShareVersionWatch } from '../useShareVersionWatch'

async function advance(ms) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms) })
}

describe('useShareVersionWatch', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    checkShareVersion.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('reports an update once the server version is newer', async () => {
    checkShareVersion.mockResolvedValue({ version: 2 })
    const { result } = renderHook(() => useShareVersionWatch('AB12', 1))
    expect(result.current).toBe(false)
    await advance(60000)
    expect(checkShareVersion).toHaveBeenCalledWith('AB12')
    expect(result.current).toBe(true)
  })

  it('stays false when the version is unchanged', async () => {
    checkShareVersion.mockResolvedValue({ version: 1 })
    const { result } = renderHook(() => useShareVersionWatch('AB12', 1))
    await advance(60000)
    expect(result.current).toBe(false)
  })

  it('ignores failed checks', async () => {
    checkShareVersion.mockRejectedValue(Object.assign(new Error('expired'), { code: 'expired' }))
    const { result } = renderHook(() => useShareVersionWatch('AB12', 1))
    await advance(60000)
    expect(result.current).toBe(false)
  })

  it('checks right away when the page becomes visible again', async () => {
    checkShareVersion.mockResolvedValue({ version: 3 })
    const { result } = renderHook(() => useShareVersionWatch('AB12', 1))
    const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(checkShareVersion).toHaveBeenCalledTimes(1)
    expect(result.current).toBe(true)
    spy.mockRestore()
  })

  it('resets when the loaded version catches up', async () => {
    checkShareVersion.mockResolvedValue({ version: 2 })
    const { result, rerender } = renderHook(({ v }) => useShareVersionWatch('AB12', v), { initialProps: { v: 1 } })
    await advance(60000)
    expect(result.current).toBe(true)
    rerender({ v: 2 })
    expect(result.current).toBe(false)
  })

  it('does nothing without a share code', async () => {
    renderHook(() => useShareVersionWatch(null, 1))
    await advance(120000)
    expect(checkShareVersion).not.toHaveBeenCalled()
  })
})
