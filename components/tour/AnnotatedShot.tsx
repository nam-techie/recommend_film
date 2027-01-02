'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Image from 'next/image'
import { cn } from '@/lib/utils'
import styles from './tour.module.css'

interface Picture { src: string; width: number; height: number; box: number[] }

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

/** Words go under the marked spot, or above it when there is no room, pulled a little towards the middle. In pixels of the picture. */
export function placeNote({ width, height, box: [x, y, w, h] }: Omit<Picture, 'src'>, text: string) {
  const noteWidth = Math.min(text.length * 16 + 32, width > 600 ? 340 : 230)
  const noteHeight = Math.ceil(text.length * 16 / (noteWidth - 32)) * 40 + 20, gap = 64
  const below = y + h + gap + noteHeight < height - 12
  const top = below ? y + h + gap : Math.max(12, y - gap - noteHeight)
  const centre = x + w / 2, left = clamp(centre + Math.sign(width / 2 - centre || 1) * width * 0.14 - noteWidth / 2, 16, width - noteWidth - 16)
  return { left, top, width: noteWidth, from: [left + noteWidth / 2, below ? top - 4 : top + noteHeight + 4] as const }
}

function Shot({ picture, alt, text, className }: { picture: Picture; alt: string; text: string; className: string }) {
  const { width, height, box: [x, y, w, h] } = picture
  const note = placeNote(picture, text)
  const pad = 9, cx = x + w / 2, cy = y + h / 2, rx = w / 2 + pad * 1.6, ry = h / 2 + pad
  // The arrow lands on the near edge of the ring, as close to the words as the ring allows.
  const [fx, fy] = note.from, down = fy > cy ? 1 : -1
  const tx = clamp(fx, cx - rx * 0.45, cx + rx * 0.45), ty = cy + down * (ry * Math.sqrt(1 - ((tx - cx) / rx) ** 2) + 12)
  const bx = (fx + tx) / 2 - (ty - fy) * 0.3, by = (fy + ty) / 2 + (tx - fx) * 0.3
  const angle = Math.atan2(ty - by, tx - bx)
  const wing = (turn: number) => `${tx - 17 * Math.cos(angle + turn)} ${ty - 17 * Math.sin(angle + turn)}`
  return (
    <div className={cn(styles.shot, className)} style={{ '--shot-width': width, aspectRatio: `${width} / ${height}` } as CSSProperties}>
      <Image src={picture.src} alt={alt} fill sizes={width > 600 ? '(max-width: 1600px) 60vw, 900px' : '320px'} className="object-cover" />
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden className={styles.drawing}>
        {/* One path with a hole: everything but the button goes dark. */}
        <path className={styles.dim} fillRule="evenodd" d={`M0 0H${width}V${height}H0Z M${x - pad} ${y - pad}h${w + pad * 2}v${h + pad * 2}h${-w - pad * 2}Z`} />
        {/* Ends past its own start, like a ring drawn by hand. */}
        <path className={styles.ink} pathLength={1} d={`M${cx - rx * 0.7} ${cy - ry * 0.85} C${cx + rx * 0.4} ${cy - ry * 1.5} ${cx + rx * 1.25} ${cy - ry * 0.6} ${cx + rx} ${cy + ry * 0.2} S${cx - rx * 0.3} ${cy + ry * 1.45} ${cx - rx * 0.9} ${cy + ry * 0.6} S${cx - rx * 0.7} ${cy - ry * 1.1} ${cx + rx * 0.15} ${cy - ry * 1.12}`} />
        <path className={cn(styles.ink, styles.arrow)} pathLength={1} d={`M${fx} ${fy} Q${bx} ${by} ${tx} ${ty}`} />
        <path className={cn(styles.ink, styles.head)} pathLength={1} d={`M${wing(0.5)} L${tx} ${ty} L${wing(-0.5)}`} />
      </svg>
      <p className={styles.note} style={{ left: `${note.left / width * 100}%`, top: `${note.top / height * 100}%`, width: `${note.width / width * 100}%` }}>{text}</p>
    </div>
  )
}

export function AnnotatedShot({ shot, alt, text }: { shot: { desktop: Picture; mobile: Picture }; alt: string; text: string }) {
  const root = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setSeen(true); observer.disconnect() } }, { threshold: 0.55 })
    observer.observe(root.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={root} data-seen={seen} className={styles.frame}>
      <Shot picture={shot.desktop} alt={alt} text={text} className="hidden md:block" />
      <Shot picture={shot.mobile} alt={alt} text={text} className="mx-auto max-w-80 md:hidden" />
    </div>
  )
}
