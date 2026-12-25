'use client'

import { useEffect } from 'react'
import { useAppearance } from '@/hooks/useAppearance'
import { PAINTED_THEME_KEY, paintTheme } from '@/lib/appearance'

/** Paints the member's colours on the whole site, and takes them off again when the plan ends. */
export function SiteTheme() {
  const { theme, known } = useAppearance()
  useEffect(() => {
    if (!known) return
    paintTheme(theme)
    try { window.localStorage.setItem(PAINTED_THEME_KEY, theme) } catch { /* repainted on the next visit */ }
  }, [known, theme])
  return null
}
