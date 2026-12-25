import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { PLAN_DEFINITIONS, PLAN_CAPABILITIES } from '@/lib/monetization'
import { PricingPage } from '@/components/pages/PricingPage'
import { AccountPlanCard } from '@/components/account/AccountPlanCard'
import { PlanCapabilityOverview } from '@/components/admin/PlanCapabilityOverview'

const state = vi.hoisted(() => ({ plan: 'normal' as 'normal' | 'premium' | 'ultra', error: null as string | null }))
vi.mock('@/hooks/useEntitlement', () => ({ useEntitlement: () => ({
  entitlement: { uid: 'u', plan: state.plan, source: 'default', status: 'active' },
  capabilities: PLAN_CAPABILITIES[state.plan], loading: false, error: state.error, refresh: vi.fn(),
}) }))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: null, loading: false }) }))
vi.mock('@/hooks/useMonetizationSignal', () => ({ useMonetizationSignal: () => vi.fn() }))
vi.mock('@/hooks/usePlanCatalog', () => ({ usePlanCatalog: () => ({
  plans: Object.fromEntries(Object.entries(PLAN_DEFINITIONS).map(([id, plan]) => [id, { ...plan, monthlyPrice: id === 'premium' ? 48000 : plan.monthlyPrice, saleEnabled: true }])),
  loading: false, error: null,
}) }))

beforeEach(() => { state.plan = 'normal'; state.error = null })
describe('capability presentation', () => {
  it('uses dynamic prices, says no more than exists today, and tries colours without keeping them', () => {
    const view = render(<PricingPage />)
    expect(screen.getByText('48.000đ')).toBeInTheDocument()
    expect(screen.getByText('Khám phá CineMind')).toBeInTheDocument()
    expect(screen.getByText('CineMind hiểu gu của bạn')).toBeInTheDocument()
    expect(screen.getByText('Rạp phim riêng của bạn')).toBeInTheDocument()
    expect(screen.queryByText(/roadmap/i)).not.toBeInTheDocument()
    expect(screen.getByText('Gu phim: xem trước 2 thể loại')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Chọn CinePass Plus' })).toHaveAttribute('href', '/checkout?plan=premium&cycle=monthly')
    fireEvent.click(screen.getByRole('button', { name: /Theo năm/ }))
    expect(screen.getByRole('link', { name: 'Chọn CinePass Plus' })).toHaveAttribute('href', '/checkout?plan=premium&cycle=annual')
    fireEvent.click(screen.getByRole('radio', { name: 'Neon' }))
    expect(document.documentElement.dataset.theme).toBe('neon')
    view.unmount()
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })
  it.each(['normal', 'premium', 'ultra'] as const)('account summarizes %s using the same capabilities', plan => {
    state.plan = plan
    render(<AccountPlanCard />)
    expect(screen.getByRole('heading', { name: PLAN_DEFINITIONS[plan].name })).toBeInTheDocument()
    expect(screen.getByText(new RegExp('Thẻ chia sẻ · ' + PLAN_CAPABILITIES[plan].identity.shareCardThemes.length))).toBeInTheDocument()
    if (plan === 'normal') expect(screen.getByText('3 phim/ngày · 5 tập/phim/ngày')).toBeInTheDocument()
  })
  it('admin shows all 41 capability rows and is read-only', () => {
    render(<PlanCapabilityOverview />)
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(42)
    expect(within(table).queryByRole('button')).not.toBeInTheDocument()
    const remote = screen.getByRole('rowheader', { name: 'Remote Control' }).closest('tr')!
    expect(within(remote).getByText('Một phần')).toBeInTheDocument()
    expect(within(remote).getByText(/Handset.*chưa chạy verification/)).toBeInTheDocument()
  })
})
