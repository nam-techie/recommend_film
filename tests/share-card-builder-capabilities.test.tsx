import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

const state = vi.hoisted(() => ({
  plan: 'normal' as 'normal' | 'premium' | 'ultra',
  user: { uid: 'owner' },
  svg: vi.fn((input: { theme: string; fields: string[] }) => '<svg data-theme="' + input.theme + '"/>'),
  refresh: vi.fn(),
}))
vi.mock('@/lib/firebase', () => ({ auth: { currentUser: { getIdToken: async () => 'test-token' } } }))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: state.user }) }))
vi.mock('@/hooks/useEntitlement', () => ({ useEntitlement: () => ({ entitlement: { uid: 'owner', plan: state.plan }, loading: false, error: null, refresh: state.refresh }) }))
vi.mock('@/lib/share-card-artwork', () => ({
  buildShareCardSvg: (input: { theme: string; fields: string[] }) => state.svg(input),
  shareCardFilename: () => 'card.png',
  SHARE_CARD_ACCENTS: { violet: '#abc', fuchsia: '#def', cyan: '#123', amber: '#456' },
}))
import { ShareCardBuilder } from '@/components/account/ShareCardBuilder'

beforeEach(() => {
  state.plan = 'normal'; state.svg.mockClear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
    plan: state.plan, profile: { displayName: 'Owner', username: 'owner', favoriteGenres: [] },
    favoriteMovies: [], analytics: { available: true }, activity: { source: 'verified', moviesOpened: 1 },
  }), { status: 200 })))
})
afterEach(() => vi.unstubAllGlobals())

async function openStudio() {
  fireEvent.click(screen.getByRole('button', { name: /Thẻ điện ảnh/ }))
  await screen.findByRole('button', { name: /Signature/ })
}
describe('Share Card tier UX', () => {
  it('opens the free studio with only membership selected, and explains locked themes without checkout redirect', async () => {
    render(<ShareCardBuilder />)
    await openStudio()
    expect(state.svg).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'signature', fields: ['plan'] }))
    expect(screen.getByRole('button', { name: /Noir/ })).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(screen.getByRole('button', { name: /Noir/ }))
    expect(await screen.findByText(/Mẫu Noir có trong CinePass Plus/)).toBeInTheDocument()
    expect(state.svg).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'signature' }))
    expect(screen.getByRole('link', { name: /Xem quyền lợi các mẫu/ })).toHaveAttribute('href', '/pricing')
    fireEvent.click(screen.getByRole('button', { name: 'Nội dung' }))
    for (const checkbox of screen.getAllByRole('checkbox')) {
      expect(checkbox).toHaveAttribute('aria-checked', checkbox.textContent?.includes('Huy hiệu thành viên') ? 'true' : 'false')
    }
  })
  it.each([['premium', 'Noir', 'noir'], ['ultra', 'Premiere', 'premiere']] as const)('allows %s theme and resets it after downgrade', async (plan, label, theme) => {
    state.plan = plan
    const view = render(<ShareCardBuilder />)
    await openStudio()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(label) }))
    expect(state.svg).toHaveBeenLastCalledWith(expect.objectContaining({ theme }))
    state.plan = 'normal'
    view.rerender(<ShareCardBuilder />)
    await waitFor(() => expect(state.svg).toHaveBeenLastCalledWith(expect.objectContaining({ theme: 'signature', fields: ['plan'] })))
  })
})
