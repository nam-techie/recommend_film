import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_PRIVACY } from '@/lib/account-types'

const state = vi.hoisted(() => ({ query: '', user: { uid: 'u', email: 'a@b.c', emailVerified: true, providerData: [], getIdToken: async () => 'token' }, write: vi.fn(), fetch: vi.fn() }))
vi.mock('firebase/database', () => ({ ref: (_: unknown, path?: string) => ({ path, key: 'k' }), push: () => ({ key: 'k' }), set: async () => {}, update: state.write, serverTimestamp: () => 0, onDisconnect: () => ({ remove() {}, set() {} }),
  onValue: (target: { path: string }, next: (value: object) => void) => {
    const value = target.path.startsWith('friendships') ? { f: { uid: 'f', displayName: 'Lan', username: 'lan' } } : target.path.startsWith('accountSessions') ? { a: { id: 'a', startedAt: 1, endedAt: 2, device: 'desktop', browser: 'Chrome' }, b: { id: 'b', startedAt: 3, endedAt: 4, device: 'desktop', browser: 'Chrome' } } : null
    next({ exists: () => value !== null, val: () => value }); return () => {}
  } }))
vi.mock('@/lib/firebase', () => ({ database: {}, auth: { currentUser: { getIdToken: async () => 'token' } } }))
vi.mock('@/lib/account-service', () => ({ normalizePublicProfile: (value: object) => value, profileFromAuthUser: () => ({}), normalizeLibraryItem: (value: object) => value, removeFriend: vi.fn(async () => {}), usernameAvailable: async () => true }))
vi.mock('@/lib/social-api', () => ({}))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: state.user, loading: false }) }))
vi.mock('@/hooks/useWatchProgress', () => ({ useWatchProgress: () => ({ records: {}, episodeRecords: [] }) }))
vi.mock('@/hooks/useEntitlement', () => ({ useEntitlement: () => ({ entitlement: null }) }))
vi.mock('next/navigation', () => ({ useRouter: () => router, useSearchParams: () => params }))
vi.mock('next/dynamic', () => ({ default: () => () => null }))
const router = { push: vi.fn(), replace: vi.fn() }
let params = new URLSearchParams()
import { AccountPage } from '@/components/account/AccountPage'
import { useAccount } from '@/hooks/useAccount'
import { removeFriend } from '@/lib/account-service'

const profile = { uid: 'u', displayName: 'An', username: 'an', favoriteGenres: [], updatedAt: 1 }
const settings = { privacy: { ...DEFAULT_PRIVACY, showWatchlist: true }, emailNotifications: true, personalizationEnabled: true, updatedAt: 1 }
let saving: { ok: boolean; body: object }
beforeEach(() => {
  state.write.mockReset().mockResolvedValue(undefined); saving = { ok: false, body: { error: 'Máy chủ bận.' } }
  vi.stubGlobal('fetch', vi.fn(async (path: string) => path.includes('bootstrap') ? { ok: true, json: async () => ({ profile }) } : path.includes('settings') ? { ok: saving.ok, json: async () => saving.body } : { ok: false, json: async () => ({}) }))
})
const open = async (query: string) => { params = new URLSearchParams(query); render(<AccountPage />); await screen.findByRole('navigation', { name: 'Mục tài khoản' }) }

describe('account page', () => {
  it.each([['', 'Tổng quan'], ['tab=notifications', 'Bạn bè'], ['tab=plan', 'Cài đặt'], ['upgrade=success', 'Cài đặt'], ['tab=activity', 'Cài đặt'], ['tab=constructor', 'Tổng quan']])('opens old link "%s" in the right section', async (query, label) => {
    await open(query)
    const menu = screen.getByRole('navigation', { name: 'Mục tài khoản' })
    expect(menu.querySelectorAll('button')).toHaveLength(5)
    expect(menu.querySelector('[aria-current=page]')).toHaveTextContent(label)
  })
  it('puts a privacy switch back and says so when saving fails', async () => {
    await open('tab=privacy')
    const box = screen.getByRole('checkbox', { name: /Hồ sơ công khai/ }) as HTMLInputElement, before = box.checked
    fireEvent.click(box)
    expect(await screen.findByText('Chưa lưu được. Máy chủ bận.')).toBeInTheDocument()
    expect(box.checked).toBe(before)
  })
  it('unfriends only on the second click, and lists a device once', async () => {
    await open('tab=friends')
    fireEvent.click(await screen.findByRole('button', { name: 'Hủy kết bạn' })); expect(removeFriend).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Chắc chắn hủy?' })); expect(removeFriend).toHaveBeenCalledWith('u', 'f')
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' })); fireEvent.click(screen.getByRole('button', { name: 'Bảo mật' }))
    expect(screen.getAllByText('Máy tính, Chrome')).toHaveLength(1)
  })
  it('copies the film list out only when it is meant to be public', async () => {
    const { result } = renderHook(() => useAccount())
    await waitFor(() => expect(result.current.loading).toBe(false))
    saving = { ok: true, body: { settings: { ...settings, privacy: { ...settings.privacy, showWatchlist: false } } } }
    await act(() => result.current.updateSettings(settings))
    expect(state.write).not.toHaveBeenCalled()
    saving = { ok: true, body: { settings } }
    await act(() => result.current.updateSettings(settings))
    expect(state.write).toHaveBeenCalledWith(expect.anything(), { 'publicWatchlists/u': {} })
  })
})
