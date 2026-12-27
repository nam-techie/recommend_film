import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
const state = vi.hoisted(() => ({ plan: 'premium', uid: 'u', fetch: vi.fn(), token: vi.fn(async () => 'token') }))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: { uid: state.uid, getIdToken: state.token } }) }))
vi.mock('@/hooks/useEntitlement', () => ({ useEntitlement: () => ({ entitlement: { uid: state.uid, plan: state.plan } }) }))
import { MovieListsPanel } from '@/components/account/MovieListsPanel'
import { ListResult } from '@/components/account/MovieListResult'
import type { ListSummary } from '@/lib/movie-lists'
const list: ListSummary = { id: 'id', name: 'Cuối tuần', kind: 'smart', rules: ['sciFi'], movies: [], revision: 1, createdAt: 1, updatedAt: 1, locked: false }
const response = (body: unknown, ok = true) => ({ ok, json: async () => body })
beforeEach(() => {
  vi.clearAllMocks(); state.plan = 'premium'; state.uid = 'u'; vi.stubGlobal('fetch', state.fetch)
  state.fetch.mockResolvedValue(response({ lists: [], canUseSmartLists: true }))
})
describe('private lists UI', () => {
  it('creates a manual list with no client UID/tier payload', async () => {
    state.fetch.mockImplementation(async (url, options) => {
      if (options.method === 'POST') return response({ list: { ...list, kind: 'manual' } })
      return response(url.endsWith('/library') ? { items: [], next: null } : { lists: [], canUseSmartLists: true })
    })
    render(<MovieListsPanel />)
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo danh sách' }))
    fireEvent.change(screen.getByLabelText('Tên danh sách'), { target: { value: 'Friday' } })
    fireEvent.click(screen.getByRole('button', { name: 'Lưu danh sách' }))
    await waitFor(() => expect(state.fetch.mock.calls.some(([, o]) => o.method === 'POST')).toBe(true))
    const options = state.fetch.mock.calls.find(([, o]) => o.method === 'POST')![1]
    expect(JSON.parse(options.body)).toEqual({ name: 'Friday', kind: 'manual', movies: [], rules: [] })
  })
  it('allows recovery from index error and shows free upgrade context', async () => {
    state.fetch.mockResolvedValueOnce(response({ error: 'Offline' }, false)).mockResolvedValue(response({ lists: [], canUseSmartLists: false }))
    render(<MovieListsPanel />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Offline')
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại danh sách' }))
    expect(await screen.findByRole('link', { name: 'Plus và Ultra có thêm danh sách tự cập nhật' })).toHaveAttribute('href', '/pricing')
  })
  it('does not evaluate a downgraded list and confirms deletion without deleting library', async () => {
    const api = vi.fn().mockResolvedValue({})
    render(<ListResult api={api} list={{ ...list, locked: true }} onEdit={vi.fn()} onDeleted={vi.fn()} />)
    expect(api).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Chỉnh danh sách' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Xóa danh sách' }))
    expect(api).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận xóa' }))
    await waitFor(() => expect(api).toHaveBeenCalledWith('/id', { revision: 1 }, 'DELETE'))
  })
  it('shows partial pages honestly and appends subsequent matches', async () => {
    const api = vi.fn().mockResolvedValueOnce({ items: [], scanned: 20, next: 'film-z', unavailable: 1 }).mockResolvedValueOnce({ items: [{ movieSlug: 'second', title: 'Second' }], scanned: 1, next: null, unavailable: 0 })
    render(<ListResult api={api} list={list} onEdit={vi.fn()} onDeleted={vi.fn()} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Xem tiếp' }))
    expect(await screen.findByRole('link', { name: 'Second' })).toHaveAttribute('href', '/movie/second')
    expect(screen.getByText(/^1 phim\.$/)).toBeInTheDocument()
    expect(screen.getByText(/danh sách có thể thiếu/)).toBeInTheDocument()
  })
  it('clears prior account results immediately on identity change', async () => {
    state.fetch.mockResolvedValue(response({ lists: [list], canUseSmartLists: true }))
    const view = render(<MovieListsPanel />)
    expect(await screen.findByRole('button', { name: 'Cuối tuần · tự cập nhật' })).toBeInTheDocument()
    state.uid = 'other'; state.fetch.mockImplementation(() => new Promise(() => {}))
    view.rerender(<MovieListsPanel />)
    expect(screen.queryByRole('button', { name: 'Cuối tuần · tự cập nhật' })).not.toBeInTheDocument()
  })
})
