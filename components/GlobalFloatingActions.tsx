'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ArrowUp } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Back to top. Stays away from pages that play video, where it would sit on the picture or the episode list. */
export function GlobalFloatingActions() {
  const pathname = usePathname()
  const [shown, setShown] = useState(false)
  const hidden = /^\/(admin|movie|watch-party|karaoke)\b/.test(pathname)

  useEffect(() => {
    const scroll = () => setShown(window.scrollY > 900)
    scroll()
    window.addEventListener('scroll', scroll, { passive: true })
    return () => window.removeEventListener('scroll', scroll)
  }, [])

  if (hidden || !shown) return null
  return <Button size="icon" variant="outline" aria-label="Lên đầu trang" data-feedback-exclude onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-40 h-11 w-11 rounded-full border-white/15 bg-surface-1/90 shadow-raised backdrop-blur md:bottom-[max(1rem,env(safe-area-inset-bottom))]"><ArrowUp className="h-4 w-4" aria-hidden /></Button>
}
