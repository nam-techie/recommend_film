'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { SITE_THEMES } from '@/lib/appearance'
import type { CinemaThemeId } from '@/lib/cinema-theme-types'
import type { TextEffectId } from '@/lib/plan-capability-types'

const MaskedHeading = dynamic(() => import('@/components/effects/MaskedHeading'), { ssr: false })
const DepthText = dynamic(() => import('@/components/effects/DepthText'), { ssr: false })
const FuzzyText = dynamic(() => import('@/components/effects/FuzzyText'), { ssr: false })

const DISPLAY_SIZE = 'clamp(2.125rem, 1.1rem + 4.2vw, 4.5rem)'

/** The canvas effect draws one line, so long titles are cut into short ones at spaces. */
export function titleLines(text: string, max = 14) {
  const lines: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines.length - 1
    if (last >= 0 && `${lines[last]} ${word}`.length <= max) lines[last] += ` ${word}`
    else lines.push(word)
  }
  return lines
}

/** Share of the box width given to one line of letters. Only very long names shrink, so banners stay the same size. */
export const titleScale = (text: string) => text.length > 70 ? 0.06 : text.length > 45 ? 0.08 : 0.1

// Graphemes, so a Vietnamese letter never loses its tone mark.
const letters = (text: string) => Array.from(new Intl.Segmenter('vi').segment(text), (part) => part.segment)

function Rotating({ names }: { names: string[] }) {
  const [index, setIndex] = useState(0)
  useEffect(() => {
    if (names.length < 2 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % names.length), 3500)
    return () => window.clearInterval(timer)
  }, [names.length])

  return (
    <span className="grid items-end [perspective:600px]">
      {names.map((name, position) => (
        <span key={name} className={`[grid-area:1/1] ${position === index ? '' : 'invisible'}`}>
          {name.split(' ').map((word, wordIndex) => (
            <span key={wordIndex}>
              <span className="inline-block whitespace-nowrap">
                {letters(word).map((letter, letterIndex) => <span key={`${index}-${letterIndex}`} className="rotating-letter" style={{ animationDelay: `${wordIndex * 90 + letterIndex * 30}ms` }}>{letter}</span>)}
              </span>{' '}
            </span>
          ))}
        </span>
      ))}
    </span>
  )
}

/** The four drawn styles. Screen readers always get the plain text. */
export default function StyledTitle({ titleStyle, theme, text, otherText, image }: { titleStyle: TextEffectId; theme: CinemaThemeId; text: string; otherText?: string; image: string }) {
  const title = text.normalize('NFC')

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="block">
        {/* The glow edges only the outer shape; an SVG stroke would also draw the overlaps inside each letter. */}
        {titleStyle === 'masked' && <span className="block [filter:drop-shadow(0_0_1px_#fff)_drop-shadow(0_3px_8px_rgb(0_0_0/0.7))]"><MaskedHeading tag="span" text={title} src={image} align="left" weight={900} textScale={titleScale(title)} tracking={-0.015} brightness={1.5} saturation={1.5} base="hsl(var(--accent-soft))" reveal="none" drift={0} trigger="mount" className="block" /></span>}
        {titleStyle === 'depth' && <DepthText text={title} fontSize={DISPLAY_SIZE} layers={16} depth={1.3} faceColor="#f8fafc" depthColor={SITE_THEMES[theme].strong} className="text-left" />}
        {titleStyle === 'fuzzy' && titleLines(title).map((line, index) => <span key={index} className="block" style={{ marginLeft: -41 }}><FuzzyText fontSize={DISPLAY_SIZE} fuzzRange={16} baseIntensity={0.12} hoverIntensity={0.45}>{line}</FuzzyText></span>)}
        {titleStyle === 'rotating' && <Rotating names={[...new Set([title, otherText?.normalize('NFC') || title])]} />}
      </span>
    </>
  )
}
