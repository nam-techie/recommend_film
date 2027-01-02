'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import { ChevronDown } from 'lucide-react'
import { useNearViewport } from '@/hooks/useShowcase'
import { cn } from '@/lib/utils'
import styles from './tour.module.css'

const CinemaScene = dynamic(() => import('@/components/cinema/CinemaScene'), { ssr: false })

const seats = Object.fromEntries(['A2', 'B1', 'B2', 'B4', 'C3', 'D1', 'D2', 'E3', 'E4', 'G2', 'V2', 'V3'].map((seat, i) => [seat, `guest-${i}`]))
const members = ['Minh Anh', 'Hoàng Nam', 'Thu Hà', 'Đức Huy', 'Ngọc Linh', 'Gia Bảo', 'Khánh Vy', 'Tuấn Anh', 'Phương Thảo', 'Quốc Bảo', 'Mai Chi', 'Hải Đăng']
  .map((displayName, i) => ({ memberId: `guest-${i}`, displayName, connected: true, characterGender: i % 2 ? 'female' as const : 'male' as const, accountPlan: i > 9 ? 'ultra' as const : 'normal' as const }))
const nothing = () => {}

/** When each caption is on screen, as a share of the scroll through this section. */
const spans = [[-1, 0.2], [0.36, 0.62], [0.8, 2]]

export function CinemaFlight({ children }: { children: ReactNode }) {
  const section = useRef<HTMLElement | null>(null)
  const captions = useRef<Array<HTMLDivElement | null>>([])
  const fly = useRef<((progress: number) => void) | null>(null)
  const current = useRef(0)
  const [watch, near] = useNearViewport()
  const attach = useCallback((element: HTMLElement | null) => { section.current = element; watch(element) }, [watch])
  const [mode, setMode] = useState<'still' | 'light' | 'full'>('still')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)'), wide = window.matchMedia('(min-width: 1024px)')
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    // Phones get the room without the audience: the figures alone are another 2.4 MB.
    const choose = () => setMode(calm.matches || saving ? 'still' : wide.matches ? 'full' : 'light')
    choose(); calm.addEventListener('change', choose)
    return () => calm.removeEventListener('change', choose)
  }, [])

  // Layout effect, so no frame runs after the section is gone.
  useLayoutEffect(() => {
    if (!near) return
    let frame = 0, last = 0
    const step = (now: number) => {
      frame = 0
      const box = section.current!.getBoundingClientRect(), length = box.height - window.innerHeight
      const target = length > 0 ? Math.min(1, Math.max(0, -box.top / length)) : 0
      // Ease towards the scroll position: a mouse wheel moves in jumps, the camera must not.
      current.current += (target - current.current) * (1 - Math.exp(-Math.min(64, now - last || 16) / 140))
      if (Math.abs(target - current.current) < 0.0005) current.current = target
      last = now
      const progress = current.current
      fly.current?.(progress)
      captions.current.forEach((caption, i) => {
        if (!caption) return
        const opacity = Math.min(1, Math.max(0, Math.min(progress - spans[i][0], spans[i][1] - progress) / 0.08))
        caption.style.opacity = String(opacity); caption.style.translate = `0 ${(1 - opacity) * 24}px`
        caption.style.visibility = opacity ? 'visible' : 'hidden'
      })
      if (progress !== target) frame = requestAnimationFrame(step); else last = 0
    }
    const wake = () => { if (!frame) frame = requestAnimationFrame(step) }
    wake(); window.addEventListener('scroll', wake, { passive: true }); window.addEventListener('resize', wake)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', wake); window.removeEventListener('resize', wake) }
  }, [near])

  const onFlight = useCallback((next: (progress: number) => void) => { fly.current = next; next(current.current) }, [])
  const preview = useMemo(() => ({ character: 'male' as const, replay: 0, onStatus: nothing }), [])
  const caption = (i: number) => (element: HTMLDivElement | null) => { captions.current[i] = element }
  const live = mode !== 'still' && near

  return (
    <section ref={attach} className={styles.flight}>
      <div className={styles.stage}>
        <Image src="/cinema/from-seat.webp" alt="" fill priority sizes="100vw" className="object-cover" />
        {live && <div aria-hidden className={cn(styles.scene, ready && styles.sceneReady)} {...({ inert: '' } as object)}>
          <CinemaScene capacity={36} seats={seats} members={members} selected={null} currentMemberId="" title="Chào mừng bạn" view="overview" resetKey={0}
            characterPreview={mode === 'full' ? preview : undefined} onFlight={onFlight} onSelect={nothing} onReady={() => setReady(true)} onError={() => setMode('still')} />
        </div>}
        <div className={styles.shade} />
        <div ref={caption(0)} className={styles.caption}>
          {children}
          <ChevronDown aria-hidden className="mt-6 h-7 w-7 text-white/80 motion-safe:animate-bounce" />
        </div>
        <div ref={caption(1)} className={cn(styles.caption, styles.later)}>
          <h2 className="text-display max-w-xl text-white">Chọn chỗ bạn thích</h2>
          <p className="mt-4 max-w-md text-lg leading-8 text-white/85">36 ghế, mỗi người một chỗ. Bạn bè ngồi đâu, bạn thấy ở đó.</p>
        </div>
        <div ref={caption(2)} className={cn(styles.caption, styles.later)}>
          <h2 className="text-display max-w-xl text-white">Rồi cùng xem một bộ phim</h2>
          <p className="mt-4 max-w-md text-lg leading-8 text-white/85">Chủ phòng bấm phát, cả phòng xem cùng lúc.</p>
        </div>
      </div>
    </section>
  )
}
