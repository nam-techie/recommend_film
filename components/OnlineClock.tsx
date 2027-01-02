'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { X } from 'lucide-react'
import { addOnline, readOnline } from '@/lib/online-clock'

const Counter = dynamic(() => import('@/components/effects/Counter'), { ssr: false })
const PUT_AWAY = 'cinemind:online-clock-hidden'

/** A small bar with the time spent here today. Counts only while the tab is in front. Put away, it returns on the next visit. */
export function OnlineClock() {
  const [seconds, setSeconds] = useState<number | null>(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    try { setShown(window.sessionStorage.getItem(PUT_AWAY) !== 'true') } catch { setShown(true) }
    setSeconds(Math.floor(readOnline()))
    let last = Date.now()
    const timer = window.setInterval(() => {
      const now = Date.now(), passed = (now - last) / 1000
      last = now
      // A long gap is a sleeping computer, not someone watching.
      if (document.visibilityState === 'visible') setSeconds(Math.floor(addOnline(Math.min(passed, 2), now)))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])
  if (seconds === null || !shown) return null
  const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds / 60) % 60
  const digits = { minDigits: 2, fontSize: 15, fontWeight: 700, direction: 'up' as const, duration: 0.5, intro: false }
  return (
    <div data-feedback-exclude className="online-clock fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-3 z-30 flex h-9 items-center gap-2 rounded-full border border-white/10 bg-bg/85 pl-3.5 text-sm text-fg-secondary shadow-card backdrop-blur-md md:bottom-4 md:left-4">
      <span aria-hidden className="h-2 w-2 rounded-full bg-ok" />
      <span className="max-sm:sr-only">Hôm nay bạn đã ở đây</span>
      <span aria-hidden className="inline-flex items-baseline text-fg"><Counter value={hours} {...digits} />:<Counter value={minutes} {...digits} />:<Counter value={seconds % 60} {...digits} /></span>
      <span className="sr-only">{hours} giờ {minutes} phút</span>
      <button type="button" aria-label="Ẩn đồng hồ" onClick={() => { setShown(false); try { window.sessionStorage.setItem(PUT_AWAY, 'true') } catch { /* back on the next page */ } }} className="flex h-9 w-9 items-center justify-center rounded-full text-fg-muted hover:text-fg"><X className="h-4 w-4" aria-hidden /></button>
    </div>
  )
}
