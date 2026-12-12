import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ShareModal } from '../ShareModal'
import { useLibraryStore } from '../../../store/libraryStore'
import { LicenseContext } from '../../../contexts/LicenseContext'

vi.mock('../../../hooks/useTurnstile', () => ({
  default: () => ({ getToken: async () => 'mock-token' }),
}))
vi.mock('../../../lib/shareApi', () => ({
  uploadShare: vi.fn(),
  updateShare: vi.fn(),
  checkShareVersion: vi.fn().mockResolvedValue({ version: 1, locked: false, hasPin: false }),
  setShareLocked: vi.fn(),
}))
vi.mock('../../../lib/exportSbp', () => ({ exportSongsAsSbp: vi.fn(), computeExportId: vi.fn().mockReturnValue(1) }))
vi.mock('qrcode', () => ({ default: { toCanvas: vi.fn() } }))
vi.mock('../../../lib/conductorApi', () => ({ createConductorSession: vi.fn().mockResolvedValue({}) }))

import { uploadShare, updateShare, checkShareVersion } from '../../../lib/shareApi'
import { exportSongsAsSbp } from '../../../lib/exportSbp'
import QRCode from 'qrcode'

const songs = [{ meta: { title: 'El Shaddai' }, id: '1' }]
const license = { isLicensed: false, licenseStatus: 'missing', licenseKey: null, setLicenseKey: vi.fn() }
const origin = window.location.origin

function renderModal(props) {
  return render(
    <LicenseContext.Provider value={license}>
      <ShareModal isOpen songs={songs} onClose={() => {}} {...props} />
    </LicenseContext.Provider>
  )
}

describe('ShareModal — No frills and App links', () => {
  beforeEach(() => {
    exportSongsAsSbp.mockResolvedValue(new Blob(['zip']))
    QRCode.toCanvas.mockClear()
  })

  it('tells the sharer they will get two links before creating one', () => {
    renderModal({ collectionId: null })
    expect(screen.getByText("You'll get two links.")).toBeInTheDocument()
  })

  it('shows the No frills link first, then the App link, each with Copy and QR', async () => {
    uploadShare.mockResolvedValue({
      shareCode: 'AB12',
      shareUrl: `${origin}/?share=AB12`,
      expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    })
    renderModal({ collectionId: null })
    fireEvent.click(screen.getByText('Create link'))
    const noFrills = await screen.findByDisplayValue(`${origin}/?read=AB12`)
    const app = screen.getByDisplayValue(`${origin}/?share=AB12`)
    expect(noFrills.compareDocumentPosition(app) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('No frills link')).toBeInTheDocument()
    expect(screen.getByText('App link')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Copy' })).toHaveLength(2)
    await waitFor(() => {
      const urls = QRCode.toCanvas.mock.calls.map(c => c[1])
      expect(urls).toEqual(expect.arrayContaining([`${origin}/?read=AB12`, `${origin}/?share=AB12`]))
    })
  })

  it('shows both links for a collection that is already shared', async () => {
    useLibraryStore.setState({
      collections: [{ id: 'coll-9', name: 'Sunday Set', createdAt: new Date().toISOString(), songIds: [], shareCode: 'ZZ99', lastVersion: 1 }],
    })
    renderModal({ collectionId: 'coll-9', collectionName: 'Sunday Set' })
    expect(screen.getByDisplayValue(`${origin}/?read=ZZ99`)).toBeInTheDocument()
    expect(screen.getByDisplayValue(`${origin}/?share=ZZ99`)).toBeInTheDocument()
    await waitFor(() => expect(checkShareVersion).toHaveBeenCalled())
  })

  it('says No frills readers will see the update after Push Update', async () => {
    useLibraryStore.setState({
      collections: [{ id: 'coll-9', name: 'Sunday Set', createdAt: new Date().toISOString(), songIds: [], shareCode: 'ZZ99', lastVersion: 1 }],
    })
    updateShare.mockResolvedValue({ version: 2, updatedAt: new Date().toISOString() })
    renderModal({ collectionId: 'coll-9', collectionName: 'Sunday Set' })
    await waitFor(() => expect(screen.getByRole('button', { name: /push update/i })).not.toBeDisabled())
    fireEvent.click(screen.getByRole('button', { name: /push update/i }))
    const done = await screen.findByText(/link updated/i)
    expect(within(done.parentElement).getByText(/Songs were updated/)).toBeInTheDocument()
  })
})
