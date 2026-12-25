'use client'

import Link from '@/components/AppLink'
import { forwardRef, useCallback, useEffect, useRef, type ComponentProps } from 'react'
import { useMonetizationSignal } from '@/hooks/useMonetizationSignal'
import type { MonetizationContext } from '@/lib/monetization-events'

type Props = ComponentProps<typeof Link> & { context: MonetizationContext; locked?: boolean }

// A view means the actual CTA is at least half visible, not merely mounted.
export const MonetizationLink = forwardRef<HTMLAnchorElement, Props>(function MonetizationLink({ context, locked = false, onClick, ...props }, forwardedRef) {
  const element = useRef<HTMLAnchorElement | null>(null)
  const signal = useMonetizationSignal()
  const ref = useCallback((node: HTMLAnchorElement | null) => {
    element.current = node
    if (typeof forwardedRef === 'function') forwardedRef(node)
    else if (forwardedRef) forwardedRef.current = node
  }, [forwardedRef])
  useEffect(() => {
    const node = element.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    let visible = false
    const viewed = () => {
      if (!visible || document.visibilityState !== 'visible') return
      signal('upgrade_cta_viewed', context)
      if (locked) signal('locked_feature_viewed', context)
    }
    const observer = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.target === node && entry.isIntersecting && entry.intersectionRatio >= 0.5)
      viewed()
    }, { threshold: 0.5 })
    observer.observe(node)
    document.addEventListener('visibilitychange', viewed)
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', viewed) }
  }, [context, locked, signal])
  return <Link {...props} ref={ref} onClick={event => {
    onClick?.(event)
    if (event.defaultPrevented) return
    signal('upgrade_cta_clicked', context)
    if (locked) signal('locked_feature_clicked', context)
  }} />
})
