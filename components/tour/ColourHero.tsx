'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { ThemeSwatches } from '@/components/appearance/ThemeSwatches'
import { useAppearance } from '@/hooks/useAppearance'
import { paintTheme } from '@/lib/appearance'
import { CINEMA_THEME_IDS, type CinemaThemeId } from '@/lib/cinema-themes'
import styles from './tour.module.css'

/** Anyone may try the colours here; leaving puts their own back, as on the pricing page. */
export function ColourHero({ children }: { children: ReactNode }) {
  const { theme } = useAppearance()
  const [tried, setTried] = useState<CinemaThemeId | null>(null)
  useEffect(() => { if (!tried) return; paintTheme(tried); return () => paintTheme(theme) }, [theme, tried])
  return (
    <section className={styles.colours}>
      <div aria-hidden className={styles.aura} />
      <div className="page-shell relative text-center">
        {children}
        <div className="mx-auto mt-10 max-w-3xl"><ThemeSwatches label="Thử màu của trang" allowed={CINEMA_THEME_IDS} value={tried || theme} onPick={setTried} /></div>
      </div>
    </section>
  )
}
