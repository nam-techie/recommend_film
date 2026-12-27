'use client'

import { useRef, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

/** One row that scrolls sideways: by finger, or with arrows for a mouse. Children are the items. */
export function Rail({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const rail = useRef<HTMLDivElement>(null)
  const scroll = (direction: 1 | -1) => rail.current?.scrollBy({ left: direction * rail.current.clientWidth * 0.85, behavior: 'smooth' })

  return (
    <div className="group/rail relative">
      <div ref={rail} className={cn('movie-rail', className)}>{children}</div>
      {([[-1, ChevronLeft, 'left-0', 'Cuộn về trước'], [1, ChevronRight, 'right-0', 'Cuộn tiếp']] as const).map(([direction, Icon, side, name]) => (
        <button key={name} type="button" aria-label={`${name}: ${label}`} onClick={() => scroll(direction)} className={cn('rail-arrow', side)}>
          <Icon className="h-6 w-6" aria-hidden />
        </button>
      ))}
    </div>
  )
}
