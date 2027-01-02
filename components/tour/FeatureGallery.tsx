'use client'

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { ChevronDown, UserPlus } from 'lucide-react'
import Link from '@/components/AppLink'
import { Button } from '@/components/ui/button'
import { useNearViewport } from '@/hooks/useShowcase'
import { coverOf, FEATURES } from './features'
import type { OpenFeature } from './TourPage'
import styles from './tour.module.css'

const CircularCarousel = dynamic(() => import('@/components/effects/CircularCarousel'), { ssr: false })
const DriftWall = dynamic(() => import('@/components/effects/DriftWall'), { ssr: false })

const cards = FEATURES.map((feature) => ({ src: coverOf(feature), title: feature.name }))
const tiles = FEATURES.flatMap((feature) => [{ image: coverOf(feature), title: feature.name, id: feature.id }, ...feature.steps.map((step) => ({ image: `/tour/${step.shot}-thumb.webp`, title: `${feature.name}: ${step.title}`, id: feature.id }))])
  // Neighbours from one feature would look alike: deal them out like cards.
  .map((tile, i, all) => all[(i * 11) % all.length])

export function FeatureGallery({ open }: { open: OpenFeature }) {
  const ring = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const [wide, setWide] = useState(false)
  const [wall, near] = useNearViewport()
  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)'), update = () => setWide(media.matches)
    update(); media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  const feature = FEATURES[active]

  const pick = (index: number) => {
    // The card is bent out of strips, so its place on the screen is the box around them.
    const strips = [...ring.current!.querySelectorAll(`[data-cc-index="${index}"] img`)].map((image) => image.parentElement!.getBoundingClientRect())
    const left = Math.min(...strips.map((box) => box.left)), top = Math.min(...strips.map((box) => box.top))
    open(FEATURES[index].id, new DOMRect(left, top, Math.max(...strips.map((box) => box.right)) - left, Math.max(...strips.map((box) => box.bottom)) - top))
  }

  return (
    <>
      <section className={styles.show} aria-label="Các chức năng">
        <h1 className={styles.showTitle}>Ở đây không chỉ có phim</h1>
        <div ref={ring} className={styles.ring}>
          <CircularCarousel items={cards} cardWidth={wide ? 300 : 230} aspectRatio={0.75} gap={wide ? 130 : 46} tilt={-7} perspective={wide ? 1700 : 1300} intro="assemble" autoplay="step" interval={3.5} cornerRadius={20}
            fadeColor="hsl(var(--bg))" ariaLabel="Vòng chức năng, dùng phím mũi tên để xoay, Enter để mở" onChange={setActive} onItemClick={(_, index) => { if (index === active) pick(index) }} />
        </div>
        <div className={styles.picked}>
          <div key={feature.id} className={styles.pickedText}>
            <h2 className="text-title-1 text-fg">{feature.name}</h2>
            <p className="mx-auto mt-2 max-w-md text-base leading-7 text-fg-secondary">{feature.text}</p>
          </div>
          <Button className="mt-4 h-12 rounded-full px-7" onClick={() => pick(active)}>Xem cách dùng</Button>
          <ChevronDown aria-hidden className="mx-auto mt-4 h-6 w-6 text-fg-muted motion-safe:animate-bounce" />
        </div>
      </section>

      <section ref={wall} className={styles.wall} aria-label="Toàn cảnh CineMind">
        {near && <DriftWall items={tiles} columns={wide ? 6 : 4} tileWidth={wide ? 300 : 190} tileHeight={wide ? 188 : 119} gap={16} speed={26} dim={0.9} fade={0.35} overlayColor="transparent" ariaLabel="Ảnh các chức năng, bấm để xem cách dùng"
          onSelect={(item, tile) => open((item as (typeof tiles)[number]).id, tile.getBoundingClientRect())} />}
        <div className={styles.finale}>
          <h2 className="text-display text-fg">Tất cả ở cùng một chỗ</h2>
          <p className="mx-auto mt-4 max-w-md text-lg leading-8 text-fg-secondary">Bấm vào ảnh bất kỳ để xem cách dùng, hoặc tạo tài khoản rồi tự khám phá.</p>
          <div className="pointer-events-auto mt-7 inline-flex flex-wrap justify-center gap-3">
            <Button asChild variant="play" className="h-12 rounded-full px-7"><Link href="/register"><UserPlus aria-hidden />Tạo tài khoản</Link></Button>
            <Button asChild variant="glass" className="h-12 rounded-full px-7"><Link href="/pricing">So sánh các gói</Link></Button>
          </div>
        </div>
      </section>
    </>
  )
}
