'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Film, LayoutGrid, Play } from 'lucide-react'
import Link from '@/components/AppLink'
import { Button } from '@/components/ui/button'
import { FeatureGallery } from './FeatureGallery'
import { FeatureView } from './FeatureView'
import { coverOf, FEATURES } from './features'
import styles from './tour.module.css'

export type OpenFeature = (id: string, from?: DOMRect) => void
const fromHash = () => FEATURES.find((feature) => `#${feature.id}` === window.location.hash)?.id ?? null

export function TourPage() {
  const [current, setCurrent] = useState<string | null>(null)
  const [cover, setCover] = useState<{ src: string; from: DOMRect } | null>(null)
  const curtain = useRef<HTMLImageElement>(null)

  // The open feature lives in the address: Back returns to the gallery, and a link can point at one feature.
  useEffect(() => {
    const read = () => setCurrent(fromHash())
    read(); window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [])
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [current])

  const go = useCallback((id: string | null) => {
    window.history.pushState(null, '', id ? `#${id}` : window.location.pathname)
    setCurrent(id)
  }, [])

  const open = useCallback<OpenFeature>((id, from) => {
    const feature = FEATURES.find((item) => item.id === id)!
    if (!from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) go(id)
    else setCover({ src: coverOf(feature), from })
  }, [go])

  // The picked picture grows until it fills the screen, the page changes behind it, and it fades away.
  useEffect(() => {
    if (!cover) return
    const image = curtain.current!, { left, top, width, height } = cover.from
    const grow = image.animate([
      { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, borderRadius: '24px' },
      { left: '0px', top: '0px', width: '100vw', height: '100vh', borderRadius: '0px' },
    ], { duration: 650, easing: 'cubic-bezier(0.7, 0, 0.2, 1)', fill: 'forwards' })
    let fade: Animation | undefined
    grow.onfinish = () => {
      go(FEATURES.find((feature) => coverOf(feature) === cover.src)!.id)
      fade = image.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 1.08 }], { duration: 600, delay: 120, easing: 'ease-out', fill: 'forwards' })
      fade.onfinish = () => setCover(null)
    }
    return () => { grow.cancel(); fade?.cancel() }
  }, [cover, go])

  const index = FEATURES.findIndex((feature) => feature.id === current)
  return (
    <>
      <header className={styles.bar}>
        <Link href="/" className="flex min-h-11 items-center gap-2.5 font-display text-lg font-black text-fg">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent"><Film className="h-5 w-5 text-accent-fg" aria-hidden /></span><span className={current ? 'max-sm:sr-only' : undefined}>CineMind</span>
        </Link>
        <div className="flex gap-2">
          {current && <Button variant="glass" className="h-11 rounded-full px-4" onClick={() => go(null)}><LayoutGrid aria-hidden /><span className="max-sm:sr-only">Tất cả chức năng</span></Button>}
          <Button asChild variant="play" className="h-11 rounded-full px-5"><Link href="/"><Play aria-hidden />Vào xem phim</Link></Button>
        </div>
      </header>
      {index < 0 ? <FeatureGallery open={open} /> : <FeatureView key={current} feature={FEATURES[index]} next={FEATURES[(index + 1) % FEATURES.length]} open={open} />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {cover && <img ref={curtain} src={cover.src} alt="" className="fixed z-[90] object-cover" />}
    </>
  )
}
