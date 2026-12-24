import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import CinemaThemePicker from '@/components/cinema/CinemaThemePicker'
import type { CinemaThemeSnapshot } from '@/lib/cinema-themes'
const snapshot: CinemaThemeSnapshot = { roomId: 'THEME1', themeId: 'default', selectedThemeId: 'default', revision: 1, checkedAt: 1, ownerPlan: 'premium', availableThemes: ['default', 'classic', 'midnight'] }
const change = vi.fn(), retry = vi.fn()
beforeEach(() => { change.mockReset(); retry.mockReset(); change.mockResolvedValue({ ok: true }) })
describe('Cinema owner theme controls', () => {
  it('shows tier availability and submits an explicit revision without optimistic apply', async () => {
    render(<CinemaThemePicker snapshot={snapshot} error={null} owner connected onChange={change} onRetry={retry} />)
    expect(screen.getByRole('option', { name: /Neon/ })).toBeDisabled()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'midnight' } })
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng cho phòng' }))
    await waitFor(() => expect(change).toHaveBeenCalledWith('midnight', 1))
    expect(screen.getByRole('heading', { name: 'Theme rạp · Default' })).toBeInTheDocument()
  })
  it('does not grant controls to a viewer and explains downgrade preservation', () => {
    render(<CinemaThemePicker snapshot={{ ...snapshot, selectedThemeId: 'neon' }} error={null} owner={false} connected onChange={change} onRetry={retry} />)
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.getByText(/Lựa chọn Neon đang được giữ/)).toBeInTheDocument()
  })
  it('disables stale actions while disconnected and offers an explicit resync', () => {
    const { rerender } = render(<CinemaThemePicker snapshot={null} error="Chưa xác minh được theme" owner connected={false} onChange={change} onRetry={retry} />)
    expect(screen.getByRole('combobox')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Tải lại theme' })).toBeDisabled()
    rerender(<CinemaThemePicker snapshot={null} error="Chưa xác minh được theme" owner connected onChange={change} onRetry={retry} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại theme' })); expect(retry).toHaveBeenCalledOnce()
  })
})
