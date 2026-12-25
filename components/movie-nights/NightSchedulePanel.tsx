'use client'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { NightView } from '@/lib/movie-night'
import type { NightAction } from './MovieNightPage'

export function NightSchedulePanel({ night, busy, act }: { night: NightView; busy: boolean; act: NightAction }) {
  const [time, setTime] = useState(''), [error, setError] = useState(''), [confirmCancel, setConfirmCancel] = useState(false)
  const schedule = night.schedule, live = schedule && schedule.status !== 'cancelled'
  if (night.kind !== 'night' || (!night.isOwner && !schedule)) return null
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError('')
    const startsAt = new Date(time).getTime()
    if (!Number.isFinite(startsAt)) { setError('Hãy chọn ngày và giờ hợp lệ.'); return }
    if (await act('schedule', { startsAt })) setTime('')
  }
  return <section className="space-y-3 border-t border-white/10 pt-6" aria-label="Lịch Movie Night">
    <h2 className="text-xl font-semibold">Lịch Movie Night</h2>
    {schedule && <p role="status" className="text-sm leading-6 text-fg-secondary">
      {schedule.status === 'cancelled' ? 'Đã hủy lịch' : schedule.status === 'active' ? 'Đã đến giờ — chủ nhóm có thể chuẩn bị Watch Party' : 'Đã hẹn'} · {new Date(schedule.startsAt).toLocaleString('vi-VN')} (giờ trên thiết bị của bạn).
    </p>}
    <p className="max-w-prose text-sm leading-6 text-fg-secondary">Nhóm nhận lời nhắc trong hộp thông báo CineMind trước giờ hẹn khoảng 10 phút. Khi đến giờ, chủ nhóm mở Watch Party rồi mời thành viên bằng chức năng trong phòng. Mỗi người giữ nguyên gói và hạn mức xem.</p>
    {night.isOwner && night.canSchedule && night.phase === 'selected' && <form onSubmit={event => void submit(event)} className="space-y-3">
      <label className="block text-sm" htmlFor="night-start">Ngày và giờ trên thiết bị của bạn</label>
      <input id="night-start" type="datetime-local" required value={time} onChange={event => setTime(event.target.value)} disabled={busy} className="min-h-11 w-full max-w-sm rounded-lg border border-white/15 bg-surface-2 px-3 text-fg focus-visible:ring-2 focus-visible:ring-accent" aria-describedby="night-time-help" />
      <p id="night-time-help" className="text-sm text-fg-secondary">Chọn từ 15 phút đến 90 ngày tới. Đổi giờ sẽ thay thế lịch cũ.</p>
      {error && <p role="alert" className="text-sm text-warn">{error}</p>}
      <div><Button className="min-h-11" disabled={busy || !time}>{busy ? 'Đang lưu…' : live ? 'Đổi giờ hẹn' : 'Đặt lịch'}</Button></div>
    </form>}
    {night.isOwner && !night.canSchedule && <p className="text-sm leading-6 text-fg-secondary">Đặt lịch và kích hoạt lịch cần CinePass Ultra hiện hành. Bạn vẫn có thể hủy lịch đã đặt.</p>}
    {night.isOwner && live && <div className="flex flex-wrap gap-2">
      {night.canSchedule && schedule.status === 'scheduled' && schedule.startsAt <= Date.now() && <Button className="min-h-11" disabled={busy} onClick={() => void act('activate_schedule', { token: schedule.token })}>Kích hoạt Movie Night</Button>}
      <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => setConfirmCancel(true)}>Hủy lịch</Button>
    </div>}
    {confirmCancel && <div className="space-y-2"><p className="text-sm leading-6">Hủy lịch và các lời nhắc còn lại? Phim đã chọn và nhóm vẫn được giữ.</p><div className="flex gap-2"><Button className="min-h-11" disabled={busy} onClick={async () => { if (await act('cancel_schedule')) setConfirmCancel(false) }}>Xác nhận hủy lịch</Button><Button variant="ghost" className="min-h-11" disabled={busy} onClick={() => setConfirmCancel(false)}>Giữ lịch</Button></div></div>}
  </section>
}
