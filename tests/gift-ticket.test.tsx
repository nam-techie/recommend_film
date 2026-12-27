import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ user: null as null | { uid: string; isAnonymous: boolean; getIdToken: () => Promise<string> }, plan: 'normal', refresh: vi.fn(async () => undefined), request: vi.fn(), approve: vi.fn(), saleEnabled: true, admin: { uid: 'admin', email: 'a@example.com' } }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/redeem' }))
vi.mock('next/image', () => ({ default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} /> }))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: state.user, loading: false }) }))
vi.mock('@/components/auth/AuthDialog', () => ({ AuthDialog: ({ children }: { children: React.ReactNode }) => <>{children}</> }))
vi.mock('@/hooks/useEntitlement', () => ({ useEntitlement: () => ({ entitlement: { uid: 'u', plan: state.plan, expiresAt: Date.now() + 1e9 }, refresh: state.refresh }) }))
vi.mock('@/hooks/useAdminApi', () => ({ useAdminApi: () => ({ user: state.admin, loading: false, logout: vi.fn(), request: state.request, denied: false }) }))
vi.mock('@/components/admin/AdminStepUpDialog', () => ({ useAdminStepUp: () => ({ approve: state.approve, dialog: null }) }))
vi.mock('@/components/admin/AdminReasonDialog', () => ({ useAdminReasonDialog: () => ({ askReason: vi.fn(), reasonDialog: null }) }))
vi.mock('@/components/admin/AdminShell', () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>, AccessDenied: () => null, AdminLogin: () => null }))
vi.mock('@/hooks/usePlanCatalog', () => ({ usePlanCatalog: () => ({ plans: { premium: { monthlyPrice: 1, annualPrice: 2, saleEnabled: true }, ultra: { monthlyPrice: 1, annualPrice: 2, saleEnabled: state.saleEnabled } } }) }))
vi.mock('qrcode', () => ({ default: { toDataURL: async () => 'data:image/png;base64,x' } }))

import { DiscountAdminPage } from '@/components/admin/DiscountAdminPage'
import { RedeemPage } from '@/components/pages/RedeemPage'

const quote = { code: 'NAMULTRA', percent: 100, targetPlan: 'ultra', billingCycle: 'monthly', canActivateWithoutPayment: true, planVersionId: 'v7' }
const answer = (body: unknown, ok = true) => ({ ok, json: async () => body })
const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock); fetchMock.mockReset(); state.refresh.mockClear(); state.request.mockReset(); state.approve.mockReset()
  state.plan = 'normal'; state.saleEnabled = true
  state.user = { uid: 'u', isAnonymous: false, getIdToken: async () => 'token' }
  window.history.replaceState(null, '', '/redeem#namultra')
})

describe('gift ticket', () => {
  it('asks a guest to sign in before anything is sent', () => {
    state.user = null
    render(<RedeemPage />)
    expect(screen.getByRole('button', { name: /Đăng nhập để nhận vé/ })).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows the ticket, then activates it with the price version that was quoted', async () => {
    fetchMock.mockResolvedValueOnce(answer({ quote })).mockResolvedValueOnce(answer({ entitlement: { plan: 'ultra', expiresAt: Date.UTC(2027, 0, 25) } }))
    render(<RedeemPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Nhận vé' }))
    expect(await screen.findByRole('heading', { name: /Nhận vé xong/ })).toBeInTheDocument()
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ code: 'NAMULTRA', planVersionId: 'v7' })
    expect(state.refresh).toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('explains a used code in plain words and warns before Plus days are lost', async () => {
    fetchMock.mockResolvedValueOnce(answer({ error: 'Bạn đã sử dụng mã giảm giá này.' }, false))
    const view = render(<RedeemPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn đã sử dụng mã này.')
    expect(screen.queryByRole('button', { name: 'Nhận vé' })).not.toBeInTheDocument()
    view.unmount()
    state.plan = 'premium'
    fetchMock.mockResolvedValueOnce(answer({ quote }))
    render(<RedeemPage />)
    expect(await screen.findByText(/phần Plus còn lại không được cộng vào/)).toBeInTheDocument()
  })

  it('lets the owner make a one-person Ultra ticket in one click and get its link', async () => {
    state.request.mockResolvedValueOnce({ codes: [] }).mockImplementationOnce(async (_path: string, init: { body: string }) => ({ code: { ...JSON.parse(init.body), status: 'active', redemptionCount: 0, createdAt: 1 } }))
    state.approve.mockImplementation(async ({ payload }: { payload: unknown }) => ({ token: 't', payloadJson: JSON.stringify(payload) }))
    render(<DiscountAdminPage />)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Tạo vé' })) })
    const sent = JSON.parse(state.request.mock.calls[1][1].body)
    expect(sent).toMatchObject({ percent: 100, targetPlan: 'ultra', billingCycle: 'monthly', maxRedemptions: 1, confirmed: true })
    expect(sent.code).toMatch(/^CINE[A-HJ-NP-Z2-9]{8}$/)
    await waitFor(() => expect(screen.getByText(`${window.location.origin}/redeem#${sent.code}`)).toBeInTheDocument())
  })

  it('warns the owner when Ultra is off sale, because the ticket would fail', async () => {
    state.saleEnabled = false
    state.request.mockResolvedValue({ codes: [] })
    render(<DiscountAdminPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Gói Ultra đang tắt bán')
  })
})
