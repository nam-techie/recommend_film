import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import CinemaThemePicker from '@/components/cinema/CinemaThemePicker'
import type { CinemaThemeSnapshot } from '@/lib/cinema-themes'
const snapshot: CinemaThemeSnapshot = { roomId: 'THEME1', themeId: 'default', selectedThemeId: 'default', revision: 1, checkedAt: 1, ownerPlan: 'premium', availableThemes: ['default', 'classic', 'midnight'] }
const change = vi.fn(), retry = vi.fn()
beforeEach(() => { change.mockReset(); retry.mockReset(); change.mockResolvedValue({ ok: true }) })
describe('Cinema owner theme controls', () => {
  it('locks colours above the plan and sends the revision without painting early', async () => {
    render(<CinemaThemePicker snapshot={snapshot} error={null} owner connected onChange={change} onRetry={retry} />)
    expect(screen.getByRole('radio', { name: 'Neon, chưa mở khóa' })).toBeDisabled()
    fireEvent.click(screen.getByRole('radio', { name: 'Đêm xanh' }))
    await waitFor(() => expect(change).toHaveBeenCalledWith('midnight', 1))
    expect(await screen.findByText('Cả phòng đã chuyển sang màu Đêm xanh.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Màu rạp: Mặc định' })).toBeInTheDocument()
  })
  it('explains a refused change and offers a reload', async () => {
    change.mockResolvedValue({ ok: false, code: 'THEME_CONFLICT' })
    render(<CinemaThemePicker snapshot={snapshot} error={null} owner connected onChange={change} onRetry={retry} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Cổ điển' }))
    expect(await screen.findByText(/vừa được đổi từ máy khác/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại màu rạp' })); expect(retry).toHaveBeenCalledOnce()
  })
  it('does not grant controls to a viewer and explains downgrade preservation', () => {
    render(<CinemaThemePicker snapshot={{ ...snapshot, selectedThemeId: 'neon' }} error={null} owner={false} connected onChange={change} onRetry={retry} />)
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.getByText(/Màu Neon vẫn được giữ/)).toBeInTheDocument()
  })
  it('disables stale actions while disconnected and offers an explicit resync', () => {
    const { rerender } = render(<CinemaThemePicker snapshot={null} error="Chưa tải được màu rạp" owner connected={false} onChange={change} onRetry={retry} />)
    expect(screen.getByRole('radio', { name: /Mặc định/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Tải lại màu rạp' })).toBeDisabled()
    rerender(<CinemaThemePicker snapshot={null} error="Chưa tải được màu rạp" owner connected onChange={change} onRetry={retry} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại màu rạp' })); expect(retry).toHaveBeenCalledOnce()
  })
})
