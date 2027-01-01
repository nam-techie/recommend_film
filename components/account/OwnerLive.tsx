'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Radio, X } from 'lucide-react'
import Link from '@/components/AppLink'
import { LivePersonRow } from '@/components/admin/LivePersonRow'
import { Button } from '@/components/ui/button'
import { useLivePeople } from '@/hooks/useLivePeople'

/** For the owner only, while using the site: who is online and what they watch. The page underneath keeps playing. */
export default function OwnerLive() {
  const [open, setOpen] = useState(false)
  const { data, error } = useLivePeople(open ? 15_000 : 60_000)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  useEffect(() => { if (open) panelRef.current?.focus() }, [open])
  const close = () => { setOpen(false); buttonRef.current?.focus() }

  return <>
    <button ref={buttonRef} type="button" aria-label={`Ai đang xem${data ? `, ${data.online} người online` : ''}`} aria-expanded={open} onClick={() => setOpen((value) => !value)} className="touch-target relative flex items-center justify-center rounded-full text-fg-secondary hover:bg-white/10 hover:text-fg max-[389px]:hidden">
      <Radio className="h-5 w-5" aria-hidden />
      {data && data.online > 0 && <span className="absolute right-0 top-0 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-surface-3 px-1 text-xs font-bold text-fg">{data.online}</span>}
    </button>
    {open && createPortal(
      <section ref={panelRef} tabIndex={-1} role="dialog" aria-label="Ai đang xem" data-feedback-redact onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Escape') close() }} className="fixed inset-0 z-[80] flex flex-col bg-surface-1 text-fg shadow-2xl outline-none sm:inset-auto sm:bottom-4 sm:right-4 sm:h-[min(34rem,calc(100dvh-6rem))] sm:w-[25rem] sm:overflow-hidden sm:rounded-2xl sm:border sm:border-white/10">
        <div className="flex h-16 shrink-0 items-center gap-2 border-b border-white/10 pl-4 pr-3"><div className="min-w-0 flex-1"><h2 className="font-semibold">Ai đang xem</h2><p className="text-xs text-fg-muted">{error || (data ? `${data.watching} đang xem · ${data.online} online` : 'Đang tải…')}</p></div><Button size="icon" variant="ghost" aria-label="Đóng" onClick={close}><X className="h-5 w-5" /></Button></div>
        <div className="flex-1 divide-y divide-white/[0.07] overflow-y-auto">{data?.people.slice(0, 30).map((person) => <LivePersonRow key={person.uid} person={person} now={data.generatedAt} />)}</div>
        <Link href="/admin/live" className="flex min-h-12 shrink-0 items-center justify-center border-t border-white/10 text-sm font-semibold text-accent-soft hover:bg-white/[0.04]">Mở trang đầy đủ</Link>
      </section>, document.body)}
  </>
}
