'use client'

import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react'
import { useId } from 'react'
import { LoaderCircle, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import styles from './KaraokeStage.module.css'

export function StageButton({ children, primary, quiet, working, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; quiet?: boolean; working?: boolean }) {
  return <Button type="button" {...props} variant={primary ? 'default' : quiet ? 'ghost' : 'outline'} aria-busy={working || undefined} className={`${styles.button} ${primary ? styles.primary : ''} ${className}`}>
    {working && <LoaderCircle className={styles.spinner} aria-hidden="true" size={18} />}{children}
  </Button>
}

export function VolumeSlider({ label, value, onChange, icon = <Volume2 size={18} aria-hidden="true" /> }: { label: string; value: number; onChange: (n: number) => void; icon?: ReactNode }) {
  const id = useId()
  return <label className={styles.volume} htmlFor={id}>
    <span>{icon}{label}<output htmlFor={id}>{value}%</output></span>
    <input id={id} aria-label={label} type="range" min="0" max="100" value={value} onChange={e => onChange(+e.target.value)} style={{ '--to': `${value}%` } as CSSProperties} />
  </label>
}

/** Upright slider. Ranges that go below zero fill from the middle, like the tone controls on an amplifier. */
export function Fader({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (n: number) => void }) {
  const at = (n: number) => (n - min) / (max - min) * 100, zero = at(Math.max(min, 0)), now = at(value)
  return <label className={styles.fader}>
    <output>{min < 0 && value > 0 ? '+' : ''}{value}<small>{unit}</small></output>
    <input aria-label={label} aria-valuetext={`${value} ${unit}`} type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} style={{ '--from': `${Math.min(zero, now)}%`, '--to': `${Math.max(zero, now)}%` } as CSSProperties} />
    <span>{label}</span>
  </label>
}
