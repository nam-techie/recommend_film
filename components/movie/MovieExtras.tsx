'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Rail } from '@/components/sections/Rail'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { MovieImage } from '@/components/ui/MovieImage'
import type { CastMember } from '@/lib/api'

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(-2).map((word) => word[0]).join('').toUpperCase()

/** Faces when TMDB has them, otherwise the names the provider lists. Not links: the provider cannot search by person. */
export function CastRow({ cast }: { cast: CastMember[] }) {
  if (!cast.length) return null
  return (
    <section>
      <h2 className="text-title-2 mb-4 text-fg">Diễn viên</h2>
      <Rail label="Diễn viên" className="movie-rail-cast">
        {cast.map((person) => (
          <div key={`${person.name}-${person.character}`} className="min-w-0 text-center">
            <span className="relative mx-auto flex aspect-square w-full max-w-28 items-center justify-center overflow-hidden rounded-full bg-surface-2 text-lg font-bold text-fg-muted">
              {person.photo ? <MovieImage src={person.photo} alt="" fill sizes="112px" className="object-cover object-top" /> : <span aria-hidden>{initials(person.name)}</span>}
            </span>
            <span className="mt-2 block truncate text-sm font-semibold text-fg">{person.name}</span>
            {person.character && <span className="block truncate text-xs text-fg-muted">{person.character}</span>}
          </div>
        ))}
      </Rail>
    </section>
  )
}

export function StillsRow({ stills, title }: { stills: string[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null)
  const step = (direction: 1 | -1) => setOpen((index) => index === null ? index : (index + direction + stills.length) % stills.length)
  if (stills.length < 2) return null
  return (
    <section>
      <h2 className="text-title-2 mb-4 text-fg">Ảnh trong phim</h2>
      <Rail label="Ảnh trong phim" className="movie-rail-wide">
        {stills.map((still, index) => (
            <button key={still} type="button" onClick={() => setOpen(index)} aria-label={`Xem ảnh ${index + 1} của ${title}`} className="relative block aspect-video w-full overflow-hidden rounded-lg bg-surface-2 ring-1 ring-white/[0.07] transition-shadow hover:ring-accent/50">
              <MovieImage src={still} alt="" fill sizes="(max-width: 640px) 76vw, (max-width: 1024px) 42vw, 340px" className="object-cover" />
            </button>
        ))}
      </Rail>
      <Dialog open={open !== null} onOpenChange={(value) => { if (!value) setOpen(null) }}>
        <DialogContent className="max-w-[min(94vw,1280px)] border-0 bg-black p-0" onKeyDown={(event) => { if (event.key === 'ArrowRight') step(1); if (event.key === 'ArrowLeft') step(-1) }}>
          <DialogTitle className="sr-only">Ảnh trong phim {title}</DialogTitle>
          <DialogDescription className="sr-only">Dùng phím mũi tên trái, phải để chuyển ảnh.</DialogDescription>
          {open !== null && (
            <div className="relative aspect-video overflow-hidden rounded-lg">
              <MovieImage key={stills[open]} src={stills[open]} alt={`Ảnh ${open + 1} trên ${stills.length}`} fill sizes="94vw" className="object-contain" />
              <button type="button" aria-label="Ảnh trước" onClick={() => step(-1)} className="touch-target absolute left-2 top-1/2 flex -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"><ChevronLeft className="h-5 w-5" /></button>
              <button type="button" aria-label="Ảnh sau" onClick={() => step(1)} className="touch-target absolute right-2 top-1/2 flex -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"><ChevronRight className="h-5 w-5" /></button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
