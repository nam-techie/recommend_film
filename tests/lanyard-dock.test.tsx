import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LanyardDock } from '@/components/lanyard/LanyardDock'

const state = vi.hoisted(() => ({ lanyard: 'standard' as 'none' | 'standard', shown: true, user: null as null | { uid: string }, props: null as any }))
// The card face is drawn on a canvas, which jsdom lacks and which would outlive the test.
vi.mock('@/components/lanyard/membership-card', () => ({ drawCodeSide: async () => 'code', drawProfileSide: async (card: { name: string; activity?: object }) => card.activity ? `${card.name} with numbers` : 'no numbers' }))
vi.mock('next/navigation', () => ({ usePathname: () => '/search' }))
vi.mock('next/dynamic', () => ({ default: () => (props: object) => { state.props = props; return null } }))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: state.user, getIdToken: async () => 'token' }) }))
vi.mock('@/hooks/useAppearance', () => ({ useAppearance: () => ({ plan: 'premium', allowed: { lanyard: state.lanyard }, prefs: { lanyard: state.shown }, update: vi.fn() }) }))

const tab = () => screen.queryByRole('button', { name: 'Thả thẻ thành viên' })

describe('lanyard dock', () => {
  beforeEach(() => { state.lanyard = 'standard'; state.shown = true; state.user = null; state.props = null; delete document.documentElement.dataset.cinemindWatching; window.sessionStorage.clear(); vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} }) })

  it('is offered only on plans with a card and when not hidden', () => {
    state.lanyard = 'none'
    const view = render(<LanyardDock />)
    expect(tab()).toBeNull()
    state.lanyard = 'standard'; state.shown = false
    view.rerender(<LanyardDock />)
    expect(tab()).toBeNull()
  })

  it('comes out from the tab and can be put away again from the keyboard', () => {
    window.sessionStorage.clear()
    render(<LanyardDock />)
    act(() => { tab()!.click() })
    act(() => { screen.getByRole('button', { name: 'Cất thẻ' }).click() })
    expect(tab()).toBeTruthy()
    expect(window.sessionStorage.getItem('cinemind:lanyard-stowed')).toBe('true')
  })

  it('gets out of the way while a film is playing', () => {
    render(<LanyardDock />)
    expect(tab()).toBeTruthy()
    act(() => { document.documentElement.dataset.cinemindWatching = 'true'; window.dispatchEvent(new Event('cinemind:watching-change')) })
    expect(tab()).toBeNull()
  })

  it('shows the numbers in front and the code behind, and leaves them out when they cannot be read', async () => {
    vi.stubGlobal('ResizeObserver', class { constructor(private done: (entries: object[]) => void) {} observe() { this.done([{ contentRect: { width: 300, height: 480 } }]) } disconnect() {} })
    const answer = vi.fn(async () => ({ ok: true, json: async () => ({ profile: { username: 'nam', displayName: 'Nam' }, favoriteMovies: [], activity: { moviesOpened: 3 } }) }))
    vi.stubGlobal('fetch', answer); state.user = { uid: 'u1' }
    const open = async () => { const view = render(<LanyardDock />); await act(async () => { tab()!.click() }); await vi.waitFor(() => expect(state.props).toBeTruthy()); view.unmount() }
    await open(); expect(state.props).toMatchObject({ frontImage: 'Nam with numbers', backImage: 'code' })
    state.props = null; await open(); expect(answer).toHaveBeenCalledOnce()
    // Another account on the same tab must not see the first one's numbers.
    state.props = null; state.user = { uid: 'u2' }; answer.mockResolvedValueOnce({ ok: false } as never)
    await open(); expect(state.props).toMatchObject({ frontImage: 'no numbers', backImage: 'code' })
  })
})
