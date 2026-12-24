'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { useAppearance } from '@/hooks/useAppearance'
import { cn } from '@/lib/utils'

/** A glass capsule around controls, for plans that include it. */
export function LiquidGlass({ children }: { children: ReactNode }) {
  const { allowed, prefs } = useAppearance()
  // Only Chromium can run an SVG filter as a backdrop; others keep the frosted version.
  const [refracts, setRefracts] = useState(false)
  useEffect(() => setRefracts('userAgentData' in navigator), [])
  if (!allowed.liquidGlass || !prefs.effects) return <>{children}</>

  return (
    <div className={cn('liquid-glass', refracts && 'liquid-glass-refract')}>
      {children}
      <svg aria-hidden className="absolute h-0 w-0">
        <filter id="liquid-glass" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.008 0.014" numOctaves="2" seed="7" result="noise" />
          <feGaussianBlur in="noise" stdDeviation="2" result="soft" />
          <feDisplacementMap in="SourceGraphic" in2="soft" scale="70" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
    </div>
  )
}
