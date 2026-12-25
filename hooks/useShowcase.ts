'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { useAppearance } from '@/hooks/useAppearance'
import type { ShowcaseId } from '@/lib/plan-capability-types'

// Big screen with a mouse, and no "reduce motion" request.
const QUERY = '(min-width: 1024px) and (hover: hover) and (prefers-reduced-motion: no-preference)'

let webgl: boolean | null = null
function hasWebGL() {
  if (webgl === null) {
    try { webgl = Boolean(document.createElement('canvas').getContext('webgl')) } catch { webgl = false }
  }
  return webgl
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia?.(QUERY)
  media?.addEventListener('change', onChange)
  return () => media?.removeEventListener('change', onChange)
}

export function useShowcase(kind: ShowcaseId) {
  const { allowed, prefs } = useAppearance()
  const capable = useSyncExternalStore(subscribe, () => Boolean(window.matchMedia?.(QUERY).matches) && hasWebGL(), () => false)
  return prefs.effects && capable && allowed.showcases.includes(kind)
}

let webgl2: boolean | null = null
function hasWebGL2() {
  if (webgl2 === null) {
    try { webgl2 = Boolean(document.createElement('canvas').getContext('webgl2')) } catch { webgl2 = false }
  }
  return webgl2
}

const CAROUSEL_QUERY = '(min-width: 768px)'
function subscribeCarousel(onChange: () => void) {
  const media = window.matchMedia?.(CAROUSEL_QUERY)
  media?.addEventListener('change', onChange)
  return () => media?.removeEventListener('change', onChange)
}

/** The resume carousel is on every plan. It has its own calm mode, so "reduce motion" does not hide it. */
export function useCarouselScreen() {
  const { prefs } = useAppearance()
  const capable = useSyncExternalStore(subscribeCarousel, () => Boolean(window.matchMedia?.(CAROUSEL_QUERY).matches) && hasWebGL2(), () => false)
  return prefs.effects && capable
}

/** True while the element is on or near the screen, so heavy canvases exist only then. */
export function useNearViewport() {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: '400px 0px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])
  return [setElement, near] as const
}
