import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ say: (_: object | null) => {} }))
vi.mock('@/lib/firebase', () => ({ auth: {}, firebaseAuthConfigured: true }))
vi.mock('@/lib/account-service', () => ({}))
vi.mock('firebase/auth', () => ({ onAuthStateChanged: (_: object, next: (user: object | null) => void) => { state.say = next; return () => {} } }))
import { AuthProvider, useAuth } from '@/components/auth/AuthProvider'

const Probe = () => { const { user, loading } = useAuth(); return <p>{loading ? 'waiting' : user ? 'member' : 'guest'}</p> }
beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); vi.stubGlobal('fetch', vi.fn(async () => ({}))) })
afterEach(() => vi.useRealTimers())
const open = async () => { render(<AuthProvider><Probe /></AuthProvider>); await act(async () => { await vi.advanceTimersByTimeAsync(10) }) }

it('knows a returning guest at once, and still accepts a member if the hint was wrong', async () => {
  localStorage.setItem('cinemind:signed-in', 'out')
  await open(); expect(screen.getByText('guest')).toBeInTheDocument()
  act(() => state.say({ uid: 'u', getIdToken: async () => 't' }))
  expect(screen.getByText('member')).toBeInTheDocument(); expect(localStorage.getItem('cinemind:signed-in')).toBe('in')
})
it('does not take a member on a slow connection for a guest', async () => {
  localStorage.setItem('cinemind:signed-in', 'in')
  await open(); await act(async () => { await vi.advanceTimersByTimeAsync(9000) })
  expect(screen.getByText('waiting')).toBeInTheDocument()
  act(() => state.say(null)); expect(screen.getByText('guest')).toBeInTheDocument(); expect(localStorage.getItem('cinemind:signed-in')).toBe('out')
})
