import { AccountAvatar } from '@/components/account/AccountAvatar'
import Link from '@/components/AppLink'
import { formatClock } from '@/components/ui/PlayerSeekBar'
import { duration, type LivePerson } from '@/lib/admin-live'
import { cn } from '@/lib/utils'

const ago = (at: number, now: number) => now - at < 60_000 ? 'vừa xong' : `${duration((now - at) / 1000)} trước`
const film = ({ title, episode }: { title: string; episode?: string }) => `${title}${episode && !/^full$/i.test(episode) ? ` · ${episode}` : ''}`

export function LivePersonRow({ person, now }: { person: LivePerson; now: number }) {
  const { watching, lastFilm } = person
  return <Link href={`/admin/users?uid=${encodeURIComponent(person.uid)}`} className="flex items-start gap-3 px-4 py-3 hover:bg-white/[0.035]">
    <span className="relative shrink-0"><AccountAvatar name={person.name} src={person.avatar} className="h-10 w-10 text-xs" /><span className={cn('absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface-1', person.online ? 'bg-ok' : 'bg-fg-faint')} /></span>
    <span className="min-w-0 flex-1 text-sm">
      <span className="flex flex-wrap items-baseline gap-x-2"><span className="truncate font-semibold">{person.name}</span><span className={cn('text-xs', person.online ? 'text-ok' : 'text-fg-muted')}>{person.online ? `online ${duration(person.visitSeconds)}${person.interacting || watching ? '' : ' · để nền'}` : person.lastSeen ? `rời đi ${ago(person.lastSeen, now)} · ở lại ${duration(person.visitSeconds)}` : 'chưa ghi nhận lần online nào'}</span></span>
      {watching
        ? <><span className="mt-1 block truncate text-fg">Đang xem {film(watching)}</span><span className="block text-xs text-fg-muted">{watching.position > 0 ? `đang ở ${formatClock(watching.position)}${watching.duration > 0 ? ` / ${formatClock(watching.duration)}` : ''} · ` : ''}xem được {duration((now - watching.since) / 1000)}{watching.together ? ' · xem chung' : ''}</span></>
        : lastFilm && <span className="mt-1 block truncate text-xs text-fg-secondary">Xem gần nhất: {film(lastFilm)}, {lastFilm.percentage}% · {ago(lastFilm.at, now)}</span>}
    </span>
  </Link>
}
