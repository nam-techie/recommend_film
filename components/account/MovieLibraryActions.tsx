'use client'

import { Bookmark, Check, Heart } from 'lucide-react'
import { AuthDialog } from '@/components/auth/AuthDialog'
import { useAuth } from '@/components/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { useAccount } from '@/hooks/useAccount'
import { cn } from '@/lib/utils'

/** Save, like and "seen" for one film. `compact` is the short version inside small cards. */
export function MovieLibraryActions({ movie, compact = false }: { movie: { slug: string; title: string; poster?: string; year?: number }; compact?: boolean }) {
  const { user } = useAuth()
  const account = useAccount()
  const item = account.watchlist[movie.slug]
  const input = { movieSlug: movie.slug, title: movie.title, poster: movie.poster, year: movie.year }
  if (!user) return <AuthDialog reason="Đăng nhập để lưu phim lại xem sau."><Button size={compact ? 'sm' : 'lg'} variant={compact ? 'outline' : 'glass'} className={compact ? '' : 'h-12 rounded-full px-6'}><Bookmark className="h-4 w-4" aria-hidden />Lưu phim</Button></AuthDialog>

  const actions = [
    { label: 'Xem sau', on: 'Đã lưu xem sau', icon: Bookmark, active: Boolean(item?.watchLater), save: { watchLater: !item?.watchLater } },
    { label: 'Yêu thích', on: 'Đã thích', icon: Heart, active: Boolean(item?.favorite), save: { favorite: !item?.favorite } },
    ...(compact ? [] : [{ label: 'Đánh dấu đã xem', on: 'Đã xem', icon: Check, active: item?.watchStatus === 'completed', save: { watchStatus: item?.watchStatus === 'completed' ? null : 'completed' as const } }]),
  ]
  return (
    <div className="flex flex-wrap gap-2">
      {actions.map(({ label, on, icon: Icon, active, save }) => compact
        ? <Button key={label} size="sm" variant={active ? 'default' : 'outline'} aria-pressed={active} disabled={account.degraded} onClick={() => void account.updateMovieLibrary(input, save)}><Icon className={cn('h-4 w-4', active && 'fill-current')} aria-hidden />{active ? on : label}</Button>
        : <Button key={label} variant="glass" aria-label={label} aria-pressed={active} title={active ? on : label} disabled={account.degraded} onClick={() => void account.updateMovieLibrary(input, save)} className={cn('h-12 w-12 rounded-full p-0', active && 'border-accent bg-accent text-accent-fg hover:bg-accent-strong')}><Icon className={cn('h-5 w-5', active && Icon !== Check && 'fill-current')} aria-hidden /></Button>)}
    </div>
  )
}
