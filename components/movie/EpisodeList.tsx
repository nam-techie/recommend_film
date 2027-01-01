'use client'

import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import type { EpisodeServer } from '@/lib/api'
import type { WatchProgress } from '@/lib/watch-party-types'
import { cn } from '@/lib/utils'

const PAGE = 50
const chip = (active: boolean) => cn('min-h-10 rounded-full border px-4 text-sm font-semibold transition-colors', active ? 'border-accent bg-accent/15 text-fg' : 'border-border text-fg-secondary hover:border-accent/50 hover:text-fg')

/** Vietsub, Thuyết minh…: the provider calls each version a server. Nothing to choose, nothing to show. */
export function VersionPicker({ servers, selected, onSelect, missing }: { servers: EpisodeServer[]; selected: number; onSelect: (server: number) => void; missing?: (server: number) => boolean }) {
  if (servers.length < 2) return null
  return (
    <div role="group" aria-label="Phiên bản" className="flex flex-wrap items-center gap-2">
      {servers.map((server, index) => <button key={`${server.server_name}-${index}`} type="button" aria-pressed={index === selected} disabled={missing?.(index)} title={missing?.(index) ? 'Bản này chưa có tập đang xem' : undefined} onClick={() => onSelect(index)} className={cn(chip(index === selected), 'disabled:cursor-not-allowed disabled:opacity-50')}>{server.server_name.replace(/^#/, '')}</button>)}
    </div>
  )
}

interface EpisodeListProps {
  servers: EpisodeServer[]
  server: number
  episode: number
  /** Watch records of this film by episode slug. */
  seen: Map<string, WatchProgress>
  onServer: (server: number) => void
  /** Versions that do not have the episode being watched. */
  missing?: (server: number) => boolean
  onPick: (episode: number) => void
}

export function EpisodeList({ servers, server, episode, seen, onServer, missing, onPick }: EpisodeListProps) {
  const list = servers[server]?.server_data || []
  const pages = Math.ceil(list.length / PAGE)
  const [page, setPage] = useState(Math.floor(episode / PAGE))
  useEffect(() => setPage(Math.floor(episode / PAGE)), [episode, server])

  return (
    <section aria-labelledby="episodes-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id="episodes-heading" className="text-title-2 text-fg">Tập phim <span className="text-base font-medium text-fg-muted">{list.length} tập</span></h2>
        <VersionPicker servers={servers} selected={server} onSelect={onServer} missing={missing} />
      </div>
      {pages > 1 && (
        <div role="group" aria-label="Nhóm tập" className="mb-3 flex flex-wrap gap-2">
          {Array.from({ length: pages }, (_, index) => <button key={index} type="button" aria-pressed={index === page} onClick={() => setPage(index)} className={chip(index === page)}>{index * PAGE + 1}–{Math.min(list.length, (index + 1) * PAGE)}</button>)}
        </div>
      )}
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8 xl:grid-cols-10">
        {list.slice(page * PAGE, (page + 1) * PAGE).map((item, offset) => {
          const index = page * PAGE + offset
          const record = seen.get(item.slug || item.name)
          const current = index === episode
          return (
            <li key={`${item.slug}-${index}`}>
              <button
                type="button"
                aria-current={current || undefined}
                aria-label={`${item.name}${record?.completed ? ', đã xem' : record ? `, xem được ${Math.round(record.percentage)}%` : ''}`}
                onClick={() => onPick(index)}
                className={cn('relative flex min-h-12 w-full items-center justify-center gap-1.5 overflow-hidden rounded-md border px-2 text-sm font-semibold transition-colors', current ? 'border-accent bg-accent/15 text-fg' : 'border-border bg-surface-1 hover:border-accent/50 hover:text-fg', !current && (record?.completed ? 'text-fg-muted' : 'text-fg-secondary'))}
              >
                {record?.completed && <Check className="h-3.5 w-3.5 shrink-0 text-ok" aria-hidden />}
                <span className="truncate">{item.name}</span>
                {record && !record.completed && <span className="absolute inset-x-0 bottom-0 h-1 bg-fg/10"><span className="block h-full bg-accent" style={{ width: `${Math.max(4, Math.min(100, record.percentage))}%` }} /></span>}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
