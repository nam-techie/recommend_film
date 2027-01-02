'use client'

import { ReactNode, Suspense, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import type { Genre } from '@/lib/api'
import { MobileTabBar } from '@/components/MobileTabBar'
import { LanyardDock } from '@/components/lanyard/LanyardDock'
import { GlobalFloatingActions } from '@/components/GlobalFloatingActions'
import { OnlineClock } from '@/components/OnlineClock'

export function AppChrome({ children, genres }: { children: ReactNode; genres: Genre[] }) {
  const pathname = usePathname()
  const [immersive, setImmersive] = useState(false)
  useEffect(() => { const listener = (event: Event) => setImmersive(Boolean((event as CustomEvent<boolean>).detail)); window.addEventListener('cinemind:immersive-change', listener); return () => window.removeEventListener('cinemind:immersive-change', listener) }, [])
  const isRoom = /^\/watch-party\/[^/]+/.test(pathname)
  // Karaoke rooms keep the header: it is the only way back to the site when a room has ended.
  const isKaraokeRoom = /^\/karaoke\/[^/]+/.test(pathname)
  const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/')
  // The introduction is a show of its own, with its own way out.
  const isTour = pathname === '/gioi-thieu'
  if (isRoom || isAdmin || isTour) return <main className="min-h-screen">{children}</main>
  if (isKaraokeRoom) return <><Suspense fallback={null}><Navbar genres={genres} /></Suspense><main>{children}</main></>
  return (
    <>
      <a
        href="#main"
        className="sr-only rounded-md bg-accent px-4 py-2 font-semibold text-accent-fg focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100]"
      >
        Bỏ qua điều hướng, tới nội dung chính
      </a>
      <div inert={immersive ? true : undefined} aria-hidden={immersive || undefined}><Suspense fallback={null}><Navbar genres={genres} /></Suspense></div>
      <main id="main" className="min-w-0 w-full flex-1 overflow-visible pb-10">{children}</main>
      <div className="pb-14 md:pb-0"><Footer /></div>
      <GlobalFloatingActions />
      {!immersive && <OnlineClock />}
      {!immersive && <MobileTabBar />}
      {!immersive && <LanyardDock />}
    </>
  )
}
