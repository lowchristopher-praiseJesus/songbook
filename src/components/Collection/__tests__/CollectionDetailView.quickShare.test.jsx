import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CollectionDetailView } from '../CollectionDetailView'

let collectionsSeed = []

const storeState = {
  selectedCollectionId: 'c1',
  get collections() { return collectionsSeed },
  index: [],
  setSelectedCollectionId: vi.fn(),
  renameCollection: vi.fn(),
  deleteCollection: vi.fn(),
  duplicateCollection: vi.fn(),
  setCollectionSongs: vi.fn(),
  removeSongFromCollection: vi.fn(),
  applyShareRefresh: vi.fn(),
  selectSong: vi.fn(),
}

vi.mock('../../../store/libraryStore', () => ({
  useLibraryStore: (selector) => selector(storeState),
}))
vi.mock('../../UGImport/UGSearchModal', () => ({ UGSearchModal: () => null }))
vi.mock('../../../lib/conductorApi', () => ({ endBroadcast: vi.fn().mockResolvedValue({ ok: true }) }))
vi.mock('../../../lib/shareApi', () => ({
  checkShareVersion: vi.fn().mockResolvedValue({ version: 1, locked: false, hasPin: false, expiresAt: '2026-08-30T00:00:00Z' }),
  fetchShare: vi.fn(),
}))
vi.mock('../../../lib/parser/sbpParser', () => ({ parseSbpFile: vi.fn() }))
vi.mock('../../../lib/mergeSharedCollection', () => ({ mergeSharedCollection: vi.fn() }))
vi.mock('../../../lib/storage', () => ({ loadSong: vi.fn(() => null) }))
vi.mock('qrcode', () => ({ default: { toCanvas: vi.fn() } }))

import QRCode from 'qrcode'
import { checkShareVersion } from '../../../lib/shareApi'

const defaultProps = { onAddToast: vi.fn(), onOpenSidebar: vi.fn() }

beforeEach(() => {
  vi.clearAllMocks()
  Object.defineProperty(window, 'location', {
    value: { origin: 'https://songsheet.example' },
    writable: true,
  })
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    writable: true,
  })
})

describe('CollectionDetailView quick-share panel', () => {
  it('does not render the Share icon when the collection has no shareCode', () => {
    collectionsSeed = [{ id: 'c1', name: 'Sunday Set', createdAt: '2026-01-01T00:00:00Z', songIds: [] }]
    render(<CollectionDetailView {...defaultProps} />)
    expect(screen.queryByRole('button', { name: 'Share collection' })).not.toBeInTheDocument()
  })

  it('renders the Share icon when the collection has an unexpired shareCode', async () => {
    collectionsSeed = [{ id: 'c1', name: 'Sunday Set', createdAt: '2026-01-01T00:00:00Z', songIds: [], shareCode: 'abc123', lastVersion: 1 }]
    render(<CollectionDetailView {...defaultProps} />)
    expect(screen.getByRole('button', { name: 'Share collection' })).toBeInTheDocument()
    await waitFor(() => expect(checkShareVersion).toHaveBeenCalledWith('abc123'))
  })

  it('clicking Share opens a panel with the No frills link first, then the App link, each with a QR code', async () => {
    collectionsSeed = [{ id: 'c1', name: 'Sunday Set', createdAt: '2026-01-01T00:00:00Z', songIds: [], shareCode: 'abc123', lastVersion: 1 }]
    render(<CollectionDetailView {...defaultProps} />)
    fireEvent.click(screen.getByRole('button', { name: 'Share collection' }))
    const noFrills = screen.getByDisplayValue('https://songsheet.example/?read=abc123')
    const app = screen.getByDisplayValue('https://songsheet.example/?share=abc123')
    expect(noFrills.compareDocumentPosition(app) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('No frills link')).toBeInTheDocument()
    expect(screen.getByText('App link')).toBeInTheDocument()
    await waitFor(() => {
      const urls = QRCode.toCanvas.mock.calls.map(c => c[1])
      expect(urls).toEqual(expect.arrayContaining([
        'https://songsheet.example/?read=abc123',
        'https://songsheet.example/?share=abc123',
      ]))
    })
  })

  it('clicking Share again closes the panel', async () => {
    collectionsSeed = [{ id: 'c1', name: 'Sunday Set', createdAt: '2026-01-01T00:00:00Z', songIds: [], shareCode: 'abc123', lastVersion: 1 }]
    render(<CollectionDetailView {...defaultProps} />)
    await waitFor(() => expect(checkShareVersion).toHaveBeenCalledWith('abc123'))
    const shareButton = screen.getByRole('button', { name: 'Share collection' })
    fireEvent.click(shareButton)
    expect(screen.getByDisplayValue('https://songsheet.example/?share=abc123')).toBeInTheDocument()
    fireEvent.click(shareButton)
    expect(screen.queryByDisplayValue('https://songsheet.example/?share=abc123')).not.toBeInTheDocument()
  })

  it('each Copy button copies its own link and shows a transient confirmation', async () => {
    collectionsSeed = [{ id: 'c1', name: 'Sunday Set', createdAt: '2026-01-01T00:00:00Z', songIds: [], shareCode: 'abc123', lastVersion: 1 }]
    render(<CollectionDetailView {...defaultProps} />)
    fireEvent.click(screen.getByRole('button', { name: 'Share collection' }))
    const [copyNoFrills, copyApp] = screen.getAllByRole('button', { name: 'Copy' })
    fireEvent.click(copyNoFrills)
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('https://songsheet.example/?read=abc123')
    fireEvent.click(copyApp)
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('https://songsheet.example/?share=abc123')
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Copied!' })).toHaveLength(2))
  })

  it('force-closes an already-open share panel when a later check reveals the link expired', async () => {
    collectionsSeed = [{ id: 'c1', name: 'Sunday Set', createdAt: '2026-01-01T00:00:00Z', songIds: [], shareCode: 'abc123', lastVersion: 1 }]
    checkShareVersion
      .mockResolvedValueOnce({ version: 1, locked: false, hasPin: false, expiresAt: '2026-08-30T00:00:00Z' })
      .mockRejectedValueOnce(Object.assign(new Error('expired'), { code: 'expired' }))
    render(<CollectionDetailView {...defaultProps} />)
    await waitFor(() => expect(checkShareVersion).toHaveBeenCalledWith('abc123'))

    fireEvent.click(screen.getByRole('button', { name: 'Share collection' }))
    expect(screen.getByDisplayValue('https://songsheet.example/?share=abc123')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }))
    await waitFor(() => expect(screen.getByText('Link expired')).toBeInTheDocument())

    expect(screen.queryByDisplayValue('https://songsheet.example/?share=abc123')).not.toBeInTheDocument()
    expect(screen.queryByDisplayValue('https://songsheet.example/?read=abc123')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save QR' })).not.toBeInTheDocument()
  })

  it('shows a Save QR button for each link once the share panel is open', async () => {
    collectionsSeed = [{ id: 'c1', name: 'Sunday Set', createdAt: '2026-01-01T00:00:00Z', songIds: [], shareCode: 'abc123', lastVersion: 1 }]
    render(<CollectionDetailView {...defaultProps} />)
    await waitFor(() => expect(checkShareVersion).toHaveBeenCalledWith('abc123'))
    expect(screen.queryByRole('button', { name: 'Save QR' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Share collection' }))
    expect(screen.getAllByRole('button', { name: 'Save QR' })).toHaveLength(2)
  })
})
