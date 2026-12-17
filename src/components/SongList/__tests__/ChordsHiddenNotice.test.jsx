import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ChordsHiddenNotice } from '../ChordsHiddenNotice'

describe('ChordsHiddenNotice', () => {
  it('offers to show chords when the reader hid them', () => {
    const onShowChords = vi.fn()
    render(<ChordsHiddenNotice onShowChords={onShowChords} />)
    expect(screen.getByText('Chords hidden')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show chords' }))
    expect(onShowChords).toHaveBeenCalledTimes(1)
  })

  it('only explains, with no button, when the sender chose lyrics only', () => {
    render(<ChordsHiddenNotice />)
    expect(screen.getByText('Lyrics-only copy from the sender')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
