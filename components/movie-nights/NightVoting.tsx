'use client'
import Link from '@/components/AppLink'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { NightView } from '@/lib/movie-night'
import type { NightAction } from './MovieNightPage'

export function NightVoting({ night, busy, act }: { night: NightView; busy: boolean; act: NightAction }) {
  const [confirm, setConfirm] = useState<string | null>(null)
  const top = night.scores[0]
  const leaders = night.scores.filter(score => top && top.yes > 0 && score.yes === top.yes && score.no === top.no).map(score => score.slug)
  const selected = night.candidates.find(movie => movie.slug === night.winner)
  const canVote = night.phase === 'voting' && !night.locked && !busy
  return <section className="space-y-4 border-t border-white/10 pt-6">
    <div><h2 className="text-xl font-semibold">{night.phase === 'voting' ? 'Cả nhóm muốn xem phim nào?' : 'Kết quả bình chọn'}</h2>
      <p className="mt-3 text-sm leading-6 text-fg-secondary">{night.totalVoters}/{night.members.length} thành viên đã bỏ ít nhất một phiếu. Mỗi người chọn muốn xem hoặc bỏ qua cho từng phim; có thể đổi phiếu trước khi chủ nhóm chốt.</p>
      <p className="mt-2 text-sm leading-6 text-fg-muted">Xếp theo nhiều phiếu muốn xem nhất, sau đó ít phiếu bỏ qua nhất. Nếu hòa, chủ nhóm chọn trong các phim đồng hạng. Không suy đoán gu của người chưa bình chọn.</p>
    </div>
    {selected && <p className="text-sm leading-6 text-accent-soft">Phim đã chốt: <Link className="font-semibold underline underline-offset-4" href={'/movie/' + selected.slug}>{selected.title}</Link>. Kết quả này không tự đổi nếu có thành viên rời nhóm.</p>}
    {Boolean(night.balancedShortlist?.length) && <div className="border-y border-white/10 py-4"><h3 className="font-semibold">Shortlist cân bằng phiếu nhóm</h3>
      <ol className="mt-3 space-y-3">{night.balancedShortlist!.map(item => {
        const candidate = night.candidates.find(movie => movie.slug === item.slug)
        return candidate ? <li key={item.slug} className="text-sm leading-6"><Link className="break-words text-accent-soft underline underline-offset-4" href={'/movie/' + item.slug}>{candidate.title}</Link><p className="text-fg-secondary">{item.explanation}</p></li> : null
      })}</ol><p className="mt-3 text-xs leading-5 text-fg-muted">Các lựa chọn sau ưu tiên phiếu của người ít được đại diện hơn, có trừ phiếu bỏ qua. Không thay đổi phim dẫn đầu hoặc quyền chốt kết quả.</p>
    </div>}
    <ul className="divide-y divide-white/10">{night.scores.map(score => {
      const movie = night.candidates.find(candidate => candidate.slug === score.slug)
      if (!movie) return null
      const own = night.ownVotes[score.slug], leading = leaders.includes(score.slug)
      const insight = night.groupInsights?.find(item => item.slug === score.slug)
      return <li key={score.slug} className="space-y-3 py-5">
        <Link href={'/movie/' + score.slug} className="inline-flex min-h-11 items-center break-words text-lg font-medium text-accent-soft underline underline-offset-4">{movie.title}{movie.year ? ' (' + movie.year + ')' : ''}</Link>
        <p className="text-sm text-fg-secondary">{score.yes} muốn xem · {score.no} bỏ qua · {Math.max(0, night.members.length - score.answered)} chưa chọn{night.phase === 'voting' && leading ? ' · đang dẫn đầu' : ''}</p>
        {insight && <p className="text-sm leading-6 text-fg-muted">{insight.explanation}</p>}
        <div className="flex flex-wrap gap-2" role="group" aria-label={'Bình chọn ' + movie.title}>
          <Button className="min-h-11" variant={own === true ? 'default' : 'outline'} aria-pressed={own === true} disabled={!canVote} onClick={() => void act('vote', { slug: score.slug, choice: true, round: night.round })}>Muốn xem</Button>
          <Button className="min-h-11" variant={own === false ? 'default' : 'outline'} aria-pressed={own === false} disabled={!canVote} onClick={() => void act('vote', { slug: score.slug, choice: false, round: night.round })}>Bỏ qua</Button>
          {night.isOwner && night.phase === 'voting' && leading && <Button className="min-h-11" variant="outline" disabled={!canVote} onClick={() => setConfirm(score.slug)}>Chốt phim này</Button>}
        </div>
        {confirm === score.slug && night.phase === 'voting' && <div role="group" aria-label="Xác nhận chốt phim" className="space-y-3 border-t border-white/10 pt-4">
          <p className="text-sm leading-6 text-fg-secondary">Chốt “{movie.title}” và kết thúc vòng bình chọn?{score.answered < night.members.length ? ' Còn ' + (night.members.length - score.answered) + ' thành viên chưa chọn cho phim này.' : ''}{leaders.length > 1 ? ' Có ' + leaders.length + ' phim đồng hạng; bạn đang chọn một phim trong số đó.' : ''}</p>
          <div className="flex flex-wrap gap-2"><Button className="min-h-11" disabled={!canVote} onClick={() => void act('select', { slug: score.slug }).then(ok => { if (ok) setConfirm(null) })}>Xác nhận chốt</Button><Button className="min-h-11" variant="ghost" disabled={busy} onClick={() => setConfirm(null)}>Chưa chốt</Button></div>
        </div>}
      </li>
    })}</ul>
    {night.phase === 'voting' && !leaders.length && <p role="status" className="text-sm text-fg-secondary">Chưa có phiếu muốn xem. Nhóm cần ít nhất một phiếu muốn xem trước khi chốt phim.</p>}
  </section>
}
