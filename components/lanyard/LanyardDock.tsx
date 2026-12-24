'use client'

import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { BadgeCheck } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { useAppearance } from '@/hooks/useAppearance'
import { cn } from '@/lib/utils'

const Lanyard = dynamic(() => import('@/components/effects/Lanyard'), { ssr: false })

const WIDE = '(min-width: 1280px) and (min-height: 700px)'
const STOWED_KEY = 'cinemind:lanyard-stowed'
const CARD_HEIGHT = 270
const FROM_RIGHT = 170
const watchMedia = (onChange: () => void) => {
  const media = window.matchMedia?.(WIDE)
  media?.addEventListener('change', onChange)
  return () => media?.removeEventListener('change', onChange)
}
const watchWatching = (onChange: () => void) => {
  window.addEventListener('cinemind:watching-change', onChange)
  return () => window.removeEventListener('cinemind:watching-change', onChange)
}

/** Full screen for a mouse, so the card can be pulled anywhere; a small box for touch, which cannot pass through. */
function Card({ onStow }: { onStow: () => void }) {
  const [mouse] = useState(() => Boolean(window.matchMedia?.('(pointer: fine)').matches))
  const [area, setArea] = useState<HTMLDivElement | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    if (!area) return
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(area)
    return () => observer.disconnect()
  }, [area])
  const { user } = useAuth()
  const { plan } = useAppearance()
  const [face, setFace] = useState('')

  useEffect(() => {
    let active = true
    const origin = window.location.origin
    void (async () => {
      let handle = ''
      try {
        if (user) {
          const [{ get, ref }, { database }] = await Promise.all([import('firebase/database'), import('@/lib/firebase')])
          if (database) handle = (await get(ref(database, `publicProfiles/${user.uid}/username`))).val() || ''
        }
      } catch { /* the card still works without the username */ }
      const { drawMembershipCard } = await import('@/components/lanyard/membership-card')
      const image = await drawMembershipCard({ plan, name: user?.displayName || 'Khán giả CineMind', handle: handle ? `@${handle}` : '', avatar: user?.photoURL, link: `${origin}${handle ? `/u/${handle}` : '/'}` })
      if (active) setFace(image)
    })()
    return () => { active = false }
  }, [user, plan])

  // Keep the card the same size and place it had in a small box, whatever the canvas measures.
  const { width, height } = size
  const share = height ? Math.min(CARD_HEIGHT, height * 0.45) / height : 0.5
  const drop = height ? Math.min(108, height * 0.22) / height : 0.22

  return (
    <div ref={setArea} className={mouse ? 'h-full w-full' : 'pointer-events-auto ml-auto mr-4 h-[min(480px,58vh)] w-[300px]'}>
      {face && height > 0 && (
        // No breeze and no drop-in: a card at rest stops rendering altogether.
        <Lanyard
          frontImage={face} cardColor={plan === 'ultra' ? '#4a1052' : '#2a1b4a'} finish="glossy" metal={plan === 'ultra' ? 'gold' : 'silver'} strapColor={plan === 'ultra' ? '#a21caf' : '#1f2333'}
          size={share} strapLength={(drop - 0.12) / 0.3} anchor={mouse ? (width - FROM_RIGHT) / width : 'center'} breeze={0} intro={false}
          passThrough={mouse} strapHint="Nhấn đúp vào dây để cất thẻ" onStrapDoubleClick={onStow}
        />
      )}
    </div>
  )
}

/** The membership card on a strap: hangs beside the home banner, elsewhere drops from a small tab. */
export function LanyardDock() {
  const pathname = usePathname()
  const { allowed, prefs } = useAppearance()
  const wide = useSyncExternalStore(watchMedia, () => Boolean(window.matchMedia?.(WIDE).matches), () => false)
  const watching = useSyncExternalStore(watchWatching, () => document.documentElement.dataset.cinemindWatching === 'true', () => false)
  const hangsByDefault = pathname === '/' && wide
  // Pulled out by hand lasts for this page; put away lasts for the visit.
  const [pulled, setPulled] = useState(false)
  const [stowed, setStowed] = useState(false)
  useEffect(() => setPulled(false), [pathname])
  useEffect(() => { try { setStowed(window.sessionStorage.getItem(STOWED_KEY) === 'true') } catch { /* storage blocked */ } }, [])
  const stow = (value: boolean) => {
    setStowed(value); setPulled(!value)
    try { window.sessionStorage.setItem(STOWED_KEY, String(value)) } catch { /* not remembered */ }
  }

  if (allowed.lanyard === 'none' || !prefs.lanyard || watching) return null
  const open = pulled || (hangsByDefault && !stowed)

  if (!open) return (
    <button type="button" onClick={() => stow(false)} aria-label="Thả thẻ thành viên" className="group fixed right-6 top-16 z-40 hidden flex-col items-center md:flex lg:top-[72px]">
      <span aria-hidden className="h-6 w-1.5 bg-gradient-to-b from-accent-strong to-accent transition-all group-hover:h-9" />
      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-surface-2 text-accent-soft shadow-card"><BadgeCheck className="h-4 w-4" aria-hidden /></span>
    </button>
  )

  // On the home page the card belongs to the first screen and scrolls away with it; elsewhere it stays put.
  return (
    <div className={cn('pointer-events-none inset-x-0 top-16 z-40 hidden md:block lg:top-[72px]', hangsByDefault ? 'absolute h-[calc(100dvh-72px)]' : 'fixed bottom-0')}>
      <Card onStow={() => stow(true)} />
      {/* Double-clicking a strap is a mouse gesture: keyboard users get a button that shows when focused. */}
      <button type="button" onClick={() => stow(true)} className="pointer-events-auto sr-only rounded-full bg-surface-2 px-4 py-2 text-sm font-semibold text-fg focus:not-sr-only focus:absolute focus:right-6 focus:top-2">Cất thẻ</button>
    </div>
  )
}
