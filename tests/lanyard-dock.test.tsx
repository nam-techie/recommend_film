import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LanyardDock } from '@/components/lanyard/LanyardDock'

const state = vi.hoisted(() => ({ lanyard: 'standard' as 'none' | 'standard', shown: true }))
vi.mock('next/navigation', () => ({ usePathname: () => '/search' }))
vi.mock('next/dynamic', () => ({ default: () => () => null }))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: null }) }))
vi.mock('@/hooks/useAppearance', () => ({ useAppearance: () => ({ plan: 'premium', allowed: { lanyard: state.lanyard }, prefs: { lanyard: state.shown }, update: vi.fn() }) }))

const tab = () => screen.queryByRole('button', { name: 'Thả thẻ thành viên' })

describe('lanyard dock', () => {
  beforeEach(() => { state.lanyard = 'standard'; state.shown = true; delete document.documentElement.dataset.cinemindWatching })

  it('is offered only on plans with a card and when not hidden', () => {
    state.lanyard = 'none'
    const view = render(<LanyardDock />)
    expect(tab()).toBeNull()
    state.lanyard = 'standard'; state.shown = false
    view.rerender(<LanyardDock />)
    expect(tab()).toBeNull()
  })

  it('gets out of the way while a film is playing', () => {
    render(<LanyardDock />)
    expect(tab()).toBeTruthy()
    act(() => { document.documentElement.dataset.cinemindWatching = 'true'; window.dispatchEvent(new Event('cinemind:watching-change')) })
    expect(tab()).toBeNull()
  })
})
