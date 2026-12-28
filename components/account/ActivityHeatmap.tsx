'use client'

import { useEffect, useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'

const DAY = 86_400_000
export const dayKey = (value: number) => {
  const date = new Date(value), pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** `values` holds one number per day; `steps` are the lowest numbers of the four shades. */
export function ActivityHeatmap({ title, summary, values: counts, steps, describe, weeks = 18 }: { title: string; summary: string; values: Record<string, number>; steps: [number, number, number, number]; describe: (value: number) => string; weeks?: number }) {
  const scroller = useRef<HTMLDivElement>(null)
  // On a phone the newest weeks are off the right edge.
  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth }, [])
  const days = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const mondayOffset = (today.getDay() + 6) % 7
    const start = new Date(today.getTime() - (mondayOffset + (weeks - 1) * 7) * DAY)
    return Array.from({ length: weeks * 7 }, (_, index) => {
      const date = new Date(start.getTime() + index * DAY)
      return { date, count: date > today ? -1 : counts[dayKey(date.getTime())] || 0 }
    })
  }, [counts, weeks])

  return <section className="rounded-2xl border border-white/10 bg-bg p-4 sm:p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold text-fg">{title}</h3><p className="mt-1 text-xs text-fg-muted">{summary}</p></div><div className="flex items-center gap-1 text-xs text-fg-muted"><span>Ít</span>{[0, 1, 2, 3, 4].map((level) => <span key={level} className={cn('h-3 w-3 rounded-sm', level === 0 ? 'bg-white/[0.055]' : level === 1 ? 'bg-accent/25' : level === 2 ? 'bg-accent/50' : level === 3 ? 'bg-accent/75' : 'bg-accent')} />)}<span>Nhiều</span></div></div>
    <div ref={scroller} className="overflow-x-auto pb-1"><div className="grid w-max grid-flow-col grid-rows-7 gap-1" role="img" aria-label={`${title}: ${summary}`}>
      {days.map(({ date, count }) => {
        const level = steps.filter((step) => count >= step).length
        const label = new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }).format(date)
        return <span key={date.toISOString()} title={count < 0 ? '' : `${label}: ${describe(count)}`} className={cn('h-3.5 w-3.5 rounded-sm ring-1 ring-inset ring-white/[0.035]', count < 0 ? 'bg-transparent ring-0' : level === 0 ? 'bg-white/[0.055]' : level === 1 ? 'bg-accent/25' : level === 2 ? 'bg-accent/50' : level === 3 ? 'bg-accent/75' : 'bg-accent')} />
      })}
    </div></div>
  </section>
}
