'use client'

import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { BadgeCheck, EyeOff, X } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { useAppearance } from '@/hooks/useAppearance'
import { cn } from '@/lib/utils'

const Lanyard = dynamic(() => import('@/components/effects/Lanyard'), { ssr: false })

const WIDE = '(min-width: 1280px) and (min-height: 700px)'
const watchMedia = (onChange: () => void) => {
  const media = window.matchMedia?.(WIDE)
  media?.addEventListener('change', onChange)
  return () => media?.removeEventListener('change', onChange)
}
const watchWatching = (onChange: () => void) => {
  window.addEventListener('cinemind:watching-change', onChange)
  return () => window.removeEventListener('cinemind:watching-change', onChange)
}

function Card() {
  const { user } = useAuth()
  const { plan } = useAppearance()
  const [face, setFace] = useState('')

  useEffect(() => {
    let active = true
    void (async () => {
      let handle = ''
      try {
        if (user) {
          const [{ get, ref }, { database }] = await Promise.all([import('firebase/database'), import('@/lib/firebase')])
          if (database) handle = (await get(ref(database, `publicProfiles/${user.uid}/username`))).val() || ''
        }
      } catch { /* the card still works without the username */ }
      const { drawMembershipCard } = await import('@/components/lanyard/membership-card')
      const image = await drawMembershipCard({ plan, name: user?.displayName || 'Khán giả CineMind', handle: handle ? `@${handle}` : '', avatar: user?.photoURL, link: `${window.location.origin}${handle ? `/u/${handle}` : '/'}` })
      if (active) setFace(image)
    })()
    return () => { active = false }
  }, [user, plan])

  if (!face) return null
  // No breeze and no drop-in: a card at rest stops rendering altogether.
  return <Lanyard frontImage={face} cardColor={plan === 'ultra' ? '#4a1052' : '#2a1b4a'} finish="glossy" metal={plan === 'ultra' ? 'gold' : 'silver'} strapColor={plan === 'ultra' ? '#a21caf' : '#1f2333'} size={0.56} strapLength={0.35} breeze={0} intro={false} />
}

/** The membership card on a strap: hangs beside the home banner, elsewhere drops from a small tab. */
export function LanyardDock() {
  const pathname = usePathname()
  const { allowed, prefs, update } = useAppearance()
  const wide = useSyncExternalStore(watchMedia, () => Boolean(window.matchMedia?.(WIDE).matches), () => false)
  const watching = useSyncExternalStore(watchWatching, () => document.documentElement.dataset.cinemindWatching === 'true', () => false)
  const hangsByDefault = pathname === '/' && wide
  // null follows the page default; a click overrides it until the page changes.
  const [choice, setChoice] = useState<boolean | null>(null)
  useEffect(() => setChoice(null), [pathname])

  if (allowed.lanyard === 'none' || !prefs.lanyard || watching) return null
  const open = choice ?? hangsByDefault

  if (!open) return (
    <button type="button" onClick={() => setChoice(true)} aria-label="Thả thẻ thành viên" className="group fixed right-6 top-16 z-40 hidden flex-col items-center md:flex lg:top-[72px]">
      <span aria-hidden className="h-6 w-1.5 bg-gradient-to-b from-accent-strong to-accent transition-all group-hover:h-9" />
      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-surface-2 text-accent-soft shadow-card"><BadgeCheck className="h-4 w-4" aria-hidden /></span>
    </button>
  )

  // On the home page the card belongs to the banner and scrolls away with it; elsewhere it stays put.
  return (
    <div className={cn('right-4 top-16 z-40 hidden w-[300px] md:block lg:top-[72px]', hangsByDefault ? 'absolute' : 'fixed')}>
      <div className="h-[min(480px,58vh)]"><Card /></div>
      <div className="flex justify-center gap-2">
        <button type="button" onClick={() => setChoice(false)} className="inline-flex h-8 items-center gap-1 rounded-full border border-white/15 bg-bg/80 px-3 text-xs font-semibold text-fg-secondary backdrop-blur hover:text-fg"><X className="h-3.5 w-3.5" aria-hidden />Cất thẻ</button>
        <button type="button" onClick={() => update({ lanyard: false })} title="Bật lại trong nút Giao diện" className="inline-flex h-8 items-center gap-1 rounded-full border border-white/15 bg-bg/80 px-3 text-xs font-semibold text-fg-muted backdrop-blur hover:text-fg"><EyeOff className="h-3.5 w-3.5" aria-hidden />Ẩn hẳn</button>
      </div>
    </div>
  )
}
