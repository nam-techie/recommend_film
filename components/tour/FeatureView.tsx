'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { ArrowRight, ChevronDown } from 'lucide-react'
import Image from 'next/image'
import Link from '@/components/AppLink'
import { Button } from '@/components/ui/button'
import { AnnotatedShot } from './AnnotatedShot'
import { CardHero } from './CardHero'
import { CinemaFlight } from './CinemaFlight'
import { ColourHero } from './ColourHero'
import { coverOf, type Feature } from './features'
import shots from './shots.json'
import type { OpenFeature } from './TourPage'
import styles from './tour.module.css'

/** Runs `paint` with every scroll, at most once a frame. Not at all for people who asked for less motion. */
function useScrollPaint(paint: () => void) {
  const latest = useRef(paint); latest.current = paint
  // Layout effect: it is cleaned up together with the refs. A plain effect is cleaned up later, and a frame could paint in between.
  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const wake = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; latest.current() }) }
    wake(); window.addEventListener('scroll', wake, { passive: true }); window.addEventListener('resize', wake)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', wake); window.removeEventListener('resize', wake) }
  }, [])
}

/** The screen lies back and stands up as the page scrolls. */
function ScreenHero({ feature, children }: { feature: Feature; children: ReactNode }) {
  const screen = useRef<HTMLDivElement>(null)
  useScrollPaint(() => {
    const lean = Math.max(0, 1 - window.scrollY / (window.innerHeight * 0.55))
    screen.current!.style.transform = `perspective(1400px) rotateX(${lean * 38}deg) scale(${1 - lean * 0.08})`
  })
  const { desktop, mobile } = shots[feature.steps[0].shot]
  return (
    <section className={styles.hero}>
      <div className="page-shell text-center">{children}<ChevronDown aria-hidden className="mx-auto mt-6 h-7 w-7 text-fg-muted motion-safe:animate-bounce" /></div>
      <div ref={screen} className={styles.screen}>
        <Image src={desktop.src} alt="" width={desktop.width} height={desktop.height} priority sizes="(max-width: 1200px) 90vw, 1100px" className="hidden h-auto w-full md:block" />
        <Image src={mobile.src} alt="" width={mobile.width} height={mobile.height} priority sizes="320px" className="h-auto w-full md:hidden" />
      </div>
    </section>
  )
}

export function FeatureView({ feature, next, open }: { feature: Feature; next: Feature; open: OpenFeature }) {
  const list = useRef<HTMLOListElement>(null)
  // A card shrinks and dims while the next one slides over it.
  useScrollPaint(() => {
    const cards = [...list.current!.children] as HTMLElement[]
    cards.forEach((card, i) => {
      const following = cards[i + 1]?.getBoundingClientRect()
      const box = card.getBoundingClientRect(), covered = following && getComputedStyle(card).position === 'sticky' ? Math.min(1, Math.max(0, 1 - (following.top - box.top) / card.offsetHeight)) : 0
      const inner = card.firstElementChild as HTMLElement
      inner.style.transform = `scale(${1 - covered * 0.07})`; inner.style.filter = covered ? `brightness(${1 - covered * 0.5})` : ''
    })
  })

  const intro = <>
    <h1 className="text-display mx-auto max-w-3xl text-fg">{feature.headline}</h1>
    <p className="mx-auto mt-4 max-w-xl text-lg leading-8 text-fg-secondary">{feature.text}</p>
  </>
  const enter = <Button asChild variant="play" className="h-12 rounded-full px-7"><Link href={feature.href}>{feature.action}<ArrowRight aria-hidden /></Link></Button>

  return (
    <div className="pb-20">
      {feature.id === 'rap-3d' ? (
        <CinemaFlight>
          <h1 className="text-display max-w-2xl text-white">{feature.headline}</h1>
          <p className="mb-7 mt-4 max-w-lg text-lg leading-8 text-white/85">{feature.text}</p>
          {enter}
        </CinemaFlight>
      ) : feature.id === 'doi-mau' ? <ColourHero>{intro}</ColourHero>
        : feature.id === 'the-thanh-vien' ? <CardHero>{intro}</CardHero>
          : <ScreenHero feature={feature}>{intro}<div className="mt-7">{enter}</div></ScreenHero>}

      <section className="page-shell pt-20 lg:pt-28">
        <h2 className="text-title-1 text-fg">Cách dùng</h2>
        <ol ref={list} className="mt-8 space-y-8">
          {feature.steps.map((step, index) => (
            <li key={step.shot} className={styles.card}>
              <div className={styles.step}>
                <div className="self-center">
                  {feature.steps.length > 1 && <span aria-hidden className={styles.number}>{index + 1}</span>}
                  <h3 className="text-title-1 mt-2 text-fg">{step.title}</h3>
                  <p className="mt-4 max-w-md text-base leading-7 text-fg-secondary">{step.text}</p>
                </div>
                <AnnotatedShot shot={shots[step.shot]} alt={step.title} text={step.note} />
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="page-shell pt-20 text-center lg:pt-28">
        <p className="mx-auto max-w-xl text-lg leading-8 text-fg-secondary">{feature.plan}</p>
        <div className="mt-6">{enter}</div>
        <button type="button" onClick={(event) => open(next.id, event.currentTarget.getBoundingClientRect())} className={styles.next}>
          <Image src={coverOf(next)} alt="" fill sizes="(max-width: 1200px) 100vw, 1100px" className="object-cover" />
          <span className={styles.nextText}><span className="text-base font-semibold text-white/80">Xem tiếp</span><span className="text-title-1 flex items-center gap-3 text-white">{next.name}<ArrowRight aria-hidden className="h-7 w-7" /></span></span>
        </button>
      </section>
    </div>
  )
}
