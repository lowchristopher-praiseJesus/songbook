import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { MobileSongToolbar } from '../MobileSongToolbar'

function setup(overrides = {}) {
  const props = {
    hidden: false,
    showSongNav: true,
    hasPrev: true,
    hasNext: true,
    onPrev: vi.fn(),
    onNext: vi.fn(),
    isFit: false,
    onToggleFit: vi.fn(),
    canDecreaseFont: true,
    canIncreaseFont: true,
    onDecreaseFont: vi.fn(),
    onIncreaseFont: vi.fn(),
    isScrolling: false,
    scrollDuration: 90,
    onScrollDurationChange: vi.fn(),
    onStartScroll: vi.fn(),
    onStopScroll: vi.fn(),
    tempoOn: false,
    bpm: 60,
    onBpmChange: vi.fn(),
    onToggleTempo: vi.fn(),
    onPanelChange: vi.fn(),
    ...overrides,
  }
  render(<MobileSongToolbar {...props} />)
  return props
}

const bar = () => screen.getByRole('navigation', { name: 'Song tools' })

describe('MobileSongToolbar', () => {
  it('labels every tool in words', () => {
    setup()
    const b = within(bar())
    for (const label of ['Prev', 'Fit', 'Text size', 'Scroll', 'Tempo', 'Next']) {
      expect(b.getByText(label)).toBeInTheDocument()
    }
  })

  it('leaves out Prev and Next outside a collection', () => {
    setup({ showSongNav: false })
    expect(screen.queryByRole('button', { name: 'Previous song' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Next song' })).not.toBeInTheDocument()
  })

  it('moves between songs and disables the ends', () => {
    const p = setup({ hasPrev: false })
    expect(screen.getByRole('button', { name: 'Previous song' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Next song' }))
    expect(p.onNext).toHaveBeenCalled()
  })

  it('toggles Fit and reports its state', () => {
    const p = setup({ isFit: false })
    const fit = screen.getByRole('button', { name: 'Fit song to screen' })
    expect(fit).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(fit)
    expect(p.onToggleFit).toHaveBeenCalled()
  })

  it('changes text size and disables a limit that is reached', () => {
    const p = setup({ canIncreaseFont: false })
    expect(screen.getByRole('button', { name: 'Bigger text' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Smaller text' }))
    expect(p.onDecreaseFont).toHaveBeenCalled()
  })

  it('opens an explained auto-scroll panel with the song length', () => {
    const p = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Auto-scroll settings' }))
    const panel = screen.getByRole('dialog', { name: 'Auto-scroll' })
    expect(within(panel).getByText(/scrolls through the whole song/i)).toBeInTheDocument()
    expect(within(panel).getByText('Song length')).toBeInTheDocument()
    expect(within(panel).getByText('1:30')).toBeInTheDocument()
    expect(p.onPanelChange).toHaveBeenLastCalledWith(true)
  })

  it('adjusts the song length in 5 second steps', () => {
    const p = setup({ scrollDuration: 90 })
    fireEvent.click(screen.getByRole('button', { name: 'Auto-scroll settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Longer' }))
    expect(p.onScrollDurationChange).toHaveBeenLastCalledWith(95)
    fireEvent.click(screen.getByRole('button', { name: 'Shorter' }))
    expect(p.onScrollDurationChange).toHaveBeenLastCalledWith(85)
  })

  it('starts auto-scroll from the panel and closes it', () => {
    const p = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Auto-scroll settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Start scrolling' }))
    expect(p.onStartScroll).toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(p.onPanelChange).toHaveBeenLastCalledWith(false)
  })

  it('shows the running time on the Scroll button and can stop it', () => {
    const p = setup({ isScrolling: true, scrollDuration: 90 })
    expect(within(bar()).getByText('1:30')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Auto-scroll settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Stop scrolling' }))
    expect(p.onStopScroll).toHaveBeenCalled()
  })

  it('explains the tempo flash makes no sound and starts it', () => {
    const p = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Tempo flash settings' }))
    const panel = screen.getByRole('dialog', { name: 'Tempo flash' })
    expect(within(panel).getByText(/no sound/i)).toBeInTheDocument()
    expect(within(panel).getByText('60 BPM')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Faster' }))
    expect(p.onBpmChange).toHaveBeenLastCalledWith(65)
    fireEvent.click(within(panel).getByRole('button', { name: 'Start flash' }))
    expect(p.onToggleTempo).toHaveBeenCalled()
  })

  it('shows the tempo on the Tempo button while it is on', () => {
    setup({ tempoOn: true, bpm: 72 })
    expect(within(bar()).getByText('72 bpm')).toBeInTheDocument()
  })

  it('closes the panel with Done', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Auto-scroll settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('takes a hidden bar out of reach of taps and screen readers', () => {
    setup({ hidden: true })
    const nav = document.querySelector('nav[aria-label="Song tools"]')
    expect(nav).toHaveAttribute('aria-hidden', 'true')
    expect(nav).toHaveAttribute('inert')
  })
})
