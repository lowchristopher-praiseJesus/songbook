import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, renderHook, act } from '@testing-library/react'
import { ToastContainer } from '../Toast'
import { useToast } from '../useToast'

afterEach(() => vi.useRealTimers())

describe('toasts with an action', () => {
  it('shows the action button and dismisses the toast when it is used', () => {
    const onClick = vi.fn()
    const onDismiss = vi.fn()
    render(<ToastContainer toasts={[{ id: 1, message: 'Chords on for all songs', type: 'success', action: { label: 'Undo', onClick } }]} onDismiss={onDismiss} />)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onDismiss).toHaveBeenCalledWith(1)
  })

  it('keeps the action on the toast and lets it be dismissed early', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useToast())
    const action = { label: 'Undo', onClick: () => {} }
    act(() => { result.current.addToast('Chords on for all songs', 'success', { action }) })
    expect(result.current.toasts[0].action).toBe(action)
    act(() => { result.current.dismissToast(result.current.toasts[0].id) })
    expect(result.current.toasts).toHaveLength(0)
    act(() => { vi.advanceTimersByTime(10000) })
    expect(result.current.toasts).toHaveLength(0)
  })

  it('gives a toast with an action longer on screen', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useToast())
    act(() => { result.current.addToast('Chords on for all songs', 'success', { action: { label: 'Undo', onClick: () => {} } }) })
    act(() => { vi.advanceTimersByTime(5000) })
    expect(result.current.toasts).toHaveLength(1)
    act(() => { vi.advanceTimersByTime(3000) })
    expect(result.current.toasts).toHaveLength(0)
  })
})
