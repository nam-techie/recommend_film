import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { aggregateAdminPreferences } from '@/lib/admin-user-preferences'

const state = vi.hoisted(() => ({ live: null as null | object, request: vi.fn(), user: { uid: 'admin', email: 'admin@example.com' }, logout: vi.fn() }))
vi.mock('@/hooks/useAdminApi', () => ({ useAdminApi: () => ({ user: state.user, loading: false, denied: false, logout: state.logout, request: state.request }) }))
vi.mock('@/hooks/useAdminLivePresence', () => ({ useAdminLivePresence: () => ({ data: state.live, error: false }) }))
vi.mock('@/components/admin/AdminShell', () => ({ AdminShell: ({ children }: { children: ReactNode }) => <div>{children}</div>, AdminLogin: () => null, AccessDenied: () => null }))
vi.mock('@/components/admin/AdminStepUpDialog', () => ({ useAdminStepUp: () => ({ approve: vi.fn(), dialog: null }) }))
vi.mock('@/components/admin/EntitlementGrantAdminPanel', () => ({ EntitlementGrantAdminPanel: () => null }))
vi.mock('@/components/admin/AdminPrimitives', () => ({ FormField: () => null, AdminState: ({ title }: { title: string }) => <p>{title}</p> }))
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }: { children: ReactNode; open: boolean }) => open ? <div>{children}</div> : null,
  DialogContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
  DialogDescription: ({ children }: { children: ReactNode }) => <p>{children}</p>,
}))
import { UsersAdminPage } from '@/components/admin/UsersAdminPage'

const account = { uid: 'u', email: 'user@example.com', displayName: 'Test user', providers: ['password'], disabled: false, protectedAdmin: false, emailVerified: true, createdAt: 1, lastSignInAt: 1, entitlement: { plan: 'normal', expiresAt: null } }

describe('admin user detail lazy panels', () => {
  beforeEach(() => {
    state.request.mockReset(); state.live = null
    state.request.mockImplementation(async (path: string) => {
      if (path === '/api/admin/users/u') return { user: account }
      if (path.startsWith('/api/admin/users?')) return { users: [account], nextCursor: null }
      if (path.includes('/audit?')) return { items: [], nextCursor: null }
      if (path.endsWith('/activity')) return { films: [{ movieSlug: 'a', movieTitle: 'Phim A', episodeId: '0', episodeName: 'Tập 3', percentage: 40, updatedAt: 1 }], sessions: [] }
      if (path.endsWith('/preferences')) return aggregateAdminPreferences('u', { enabled: false, favoriteGenres: ['Sci-Fi'], library: null, sessions: null, cached: null, events: null, legacy: null })
      throw new Error(`Unexpected request: ${path}`)
    })
  })
  it('opens on what the person did and requests audit only after selecting its tab', async () => {
    render(<UsersAdminPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Quản lý' }))
    await waitFor(() => expect(state.request).toHaveBeenCalledWith('/api/admin/users/u'))
    expect(state.request.mock.calls.some(([path]) => path.includes('/audit'))).toBe(false)
    fireEvent.click(screen.getByRole('tab', { name: 'Nhật ký' }))
    await screen.findByText('Chưa có audit.')
    expect(state.request).toHaveBeenCalledWith('/api/admin/users/u/audit?limit=20')
  })
  it('shows preferences with personalization disabled and no analytics', async () => {
    render(<UsersAdminPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Quản lý' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Sở thích' }))
    expect(await screen.findByText('Sci-Fi')).toBeInTheDocument()
    expect(screen.getByText('Đã tắt')).toBeInTheDocument()
    expect(screen.getByText('Chưa có dữ liệu thư viện.')).toBeInTheDocument()
    expect(state.request.mock.calls.some(([path]) => path.includes('/insights'))).toBe(false)
    expect(screen.queryByText(/chưa đủ 3 phim/)).not.toBeInTheDocument()
  })
  it('shows the last visit, not the last time a password was typed, as last online', async () => {
    const day = (value: number) => new Date(2027, 0, value, 9, 42).getTime()
    state.live = { generatedAt: day(3), users: { u: { online: false, lastSeen: day(2), onlineSince: null, connections: 0, sessions: [] } } }
    render(<UsersAdminPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Quản lý' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Tài khoản' }))
    const shown = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(day(2))
    expect(screen.getByText('Online lần cuối').nextElementSibling).toHaveTextContent(shown)
    expect(screen.getByText('Bấm đăng nhập gần nhất').nextElementSibling).not.toHaveTextContent(shown)
  })
  it('shows the films somebody watched without asking for a code', async () => {
    render(<UsersAdminPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Quản lý' }))
    expect(await screen.findByText('Phim A · Tập 3')).toBeInTheDocument()
    expect(state.request.mock.calls.every(([, init]) => !init)).toBe(true)
  })
})
