'use client'

import { useEffect, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { Input } from '@/components/ui/input'
import styles from './tour.module.css'

const Lanyard = dynamic(() => import('@/components/effects/Lanyard'), { ssr: false })

/** The real membership card, with the name the visitor types. Nothing is sent or kept. */
export function CardHero({ children }: { children: ReactNode }) {
  const [name, setName] = useState('')
  const [faces, setFaces] = useState<{ front: string; back: string } | null>(null)
  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      const { drawCodeSide, drawProfileSide } = await import('@/components/lanyard/membership-card')
      const card = { plan: 'ultra' as const, name: name.trim() || 'Tên của bạn', handle: '', link: `${window.location.origin}/`, activity: { moviesOpened: 34, episodesWatched: 61, watchHours: 52, source: 'legacy_resume' as const }, genres: ['Hài hước', 'Phiêu lưu'] }
      const [front, back] = await Promise.all([drawProfileSide(card), drawCodeSide(card)])
      if (active) setFaces({ front, back })
    }, 250)
    return () => { active = false; window.clearTimeout(timer) }
  }, [name])
  return (
    <section className={styles.cardHero}>
      <div className="page-shell text-center lg:text-left">
        {children}
        <label className="mx-auto mt-8 block max-w-sm text-left text-sm font-semibold text-fg lg:mx-0">Tên trên thẻ
          <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={24} placeholder="Tên của bạn" autoComplete="off" className="mt-2 h-12 text-base" />
        </label>
      </div>
      <div className={styles.cardStage}>{faces && <Lanyard frontImage={faces.front} backImage={faces.back} cardColor="#2a1b4a" finish="matte" metal="gold" strapColor="#a62ce2" size={0.55} intro={false} />}</div>
    </section>
  )
}
