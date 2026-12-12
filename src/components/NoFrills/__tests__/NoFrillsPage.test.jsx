import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { parseContent } from '../../../lib/parser/contentParser'

vi.mock('../../../lib/shareApi', () => ({ fetchShareWithVersion: vi.fn() }))
vi.mock('../../../lib/parser/sbpParser', () => ({ parseSbpFile: vi.fn() }))
vi.mock('../../../hooks/useShareVersionWatch', () => ({ useShareVersionWatch: vi.fn(() => false) }))

import { fetchShareWithVersion } from '../../../lib/shareApi'
import { parseSbpFile } from '../../../lib/parser/sbpParser'
import { useShareVersionWatch } from '../../../hooks/useShareVersionWatch'
import { NoFrillsPage } from '../NoFrillsPage'

const song = (title, artist, key, body) => ({ meta: { title, artist, key }, sections: parseContent(body) })
const GRACE = song('Amazing Grace', 'John Newton', 'G', '{c: Verse 1}\n[G]Amazing grace, how [C]sweet the sound\n[G]   [C]   [D]')
const VISION = song('Be Thou My Vision', 'Irish trad.', 'D', '[D]Be Thou my [G]Vision')

function load(parsed) {
  fetchShareWithVersion.mockResolvedValue({ buffer: new ArrayBuffer(0), version: 1 })
  parseSbpFile.mockResolvedValue({ collectionName: 'Sunday Morning', lyricsOnly: false, ...parsed })
}

const scroller = () => screen.getByTestId('no-frills-scroller')

describe('NoFrillsPage', () => {
  beforeEach(() => {
    localStorage.clear()
    fetchShareWithVersion.mockReset()
    parseSbpFile.mockReset()
    useShareVersionWatch.mockReturnValue(false)
  })

  it('shows the collection name, song count, titles, subtitle and chords', async () => {
    load({ songs: [GRACE, VISION] })
    render(<NoFrillsPage shareCode="AB12" />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Sunday Morning' })).toBeInTheDocument()
    expect(screen.getByText('2 songs')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Amazing Grace' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Be Thou My Vision' })).toBeInTheDocument()
    expect(screen.getByText('John Newton · Key G')).toBeInTheDocument()
    expect(screen.getByText('Verse 1')).toBeInTheDocument()
    expect(screen.getAllByText('C').length).toBeGreaterThan(0)
    expect(fetchShareWithVersion).toHaveBeenCalledWith('AB12')
  })

  it('turns chords and the key off, remembers it, and starts off next time', async () => {
    load({ songs: [GRACE] })
    const { unmount } = render(<NoFrillsPage shareCode="AB12" />)
    const btn = await screen.findByRole('button', { name: 'Chords' })
    expect(btn).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(btn)
    expect(btn).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByText('C')).not.toBeInTheDocument()
    expect(screen.queryByText('D')).not.toBeInTheDocument() // pure chord line hidden
    expect(screen.getByText('John Newton')).toBeInTheDocument()
    expect(screen.queryByText(/Key G/)).not.toBeInTheDocument()
    expect(screen.getByText('Amazing grace, how sweet the sound')).toBeInTheDocument()
    expect(localStorage.getItem('songsheet_nofrills_chords')).toBe('false')
    unmount()
    render(<NoFrillsPage shareCode="AB12" />)
    expect(await screen.findByRole('button', { name: 'Chords' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('hides chords, key and the Chords button for a lyrics-only share', async () => {
    load({ songs: [GRACE], lyricsOnly: true })
    render(<NoFrillsPage shareCode="AB12" />)
    await screen.findByRole('heading', { level: 2, name: 'Amazing Grace' })
    expect(screen.queryByRole('button', { name: 'Chords' })).not.toBeInTheDocument()
    expect(screen.queryByText('C')).not.toBeInTheDocument()
    expect(screen.queryByText(/Key G/)).not.toBeInTheDocument()
  })

  it('zooms between 13px and 30px in steps of 2 from 17px', async () => {
    load({ songs: [GRACE] })
    render(<NoFrillsPage shareCode="AB12" />)
    await screen.findByRole('heading', { level: 2, name: 'Amazing Grace' })
    expect(scroller().style.fontSize).toBe('17px')
    fireEvent.click(screen.getByRole('button', { name: 'Larger text' }))
    fireEvent.click(screen.getByRole('button', { name: 'Larger text' }))
    expect(scroller().style.fontSize).toBe('21px')
    for (let i = 0; i < 10; i++) fireEvent.click(screen.getByRole('button', { name: 'Smaller text' }))
    expect(scroller().style.fontSize).toBe('13px')
    for (let i = 0; i < 20; i++) fireEvent.click(screen.getByRole('button', { name: 'Larger text' }))
    expect(scroller().style.fontSize).toBe('30px')
  })

  it('labels the next button Next song, or Back to top with one song', async () => {
    load({ songs: [GRACE, VISION] })
    const { unmount } = render(<NoFrillsPage shareCode="AB12" />)
    expect(await screen.findByRole('button', { name: /Next song/ })).toBeInTheDocument()
    unmount()
    load({ songs: [GRACE] })
    render(<NoFrillsPage shareCode="AB12" />)
    expect(await screen.findByRole('button', { name: /Back to top/ })).toBeInTheDocument()
  })

  it('handles a collection with no songs', async () => {
    load({ songs: [] })
    render(<NoFrillsPage shareCode="AB12" />)
    expect(await screen.findByText('No songs in this collection.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Next song|Back to top/ })).not.toBeInTheDocument()
  })

  it('falls back to a default name when the share has none', async () => {
    load({ songs: [GRACE], collectionName: null })
    render(<NoFrillsPage shareCode="AB12" />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Shared songs' })).toBeInTheDocument()
  })

  it.each([
    ['expired', 'This link has expired.'],
    ['not_found', 'This link was not found.'],
  ])('explains a %s link', async (code, message) => {
    fetchShareWithVersion.mockRejectedValue(Object.assign(new Error(code), { code }))
    render(<NoFrillsPage shareCode="AB12" />)
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('offers Retry after a network failure', async () => {
    fetchShareWithVersion.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'network_error' }))
    render(<NoFrillsPage shareCode="AB12" />)
    expect(await screen.findByText("Couldn't load the songs. Check your connection and try again.")).toBeInTheDocument()
    load({ songs: [GRACE] })
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Amazing Grace' })).toBeInTheDocument()
  })

  it('shows the update banner and refreshes on request', async () => {
    load({ songs: [GRACE] })
    useShareVersionWatch.mockReturnValue(true)
    render(<NoFrillsPage shareCode="AB12" />)
    expect(await screen.findByText('Songs were updated')).toBeInTheDocument()
    fetchShareWithVersion.mockResolvedValue({ buffer: new ArrayBuffer(0), version: 2 })
    parseSbpFile.mockResolvedValue({ collectionName: 'Sunday Morning', lyricsOnly: false, songs: [GRACE, VISION] })
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await waitFor(() => expect(fetchShareWithVersion).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole('heading', { level: 2, name: 'Be Thou My Vision' })).toBeInTheDocument()
    expect(useShareVersionWatch).toHaveBeenLastCalledWith('AB12', 2)
  })
})
