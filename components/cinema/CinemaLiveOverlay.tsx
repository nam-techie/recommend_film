'use client'

import { useEffect, useRef, useState } from 'react'
import { AudioLines } from 'lucide-react'
import { MembershipBadge } from '@/components/monetization/MembershipBadge'
import type { WatchPartyMember, WatchPartyMessage } from '@/lib/watch-party-types'
import styles from './CinemaRoom.module.css'

export default function CinemaLiveOverlay({ messages, speakers, members }: { messages: WatchPartyMessage[]; speakers: WatchPartyMember[]; members?: Record<string, WatchPartyMember> }) {
  const seen = useRef(new Set(messages.map(message => message.id)))
  const [floating, setFloating] = useState<WatchPartyMessage[]>([])
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const knownMembers = useRef(new Set(Object.keys(members || {})))
  const [entrants, setEntrants] = useState<string[]>([])
  useEffect(() => {
    if (!members) return
    const additions = Object.values(members).filter(member => !knownMembers.current.has(member.memberId) && member.connected && member.accountPlan === 'ultra')
    Object.keys(members).forEach(id => knownMembers.current.add(id))
    if (!additions.length) return
    setEntrants(current => [...current, ...additions.map(member => member.memberId)].slice(-2))
    for (const member of additions) {
      const timer = setTimeout(() => { timers.current.delete(timer); setEntrants(current => current.filter(id => id !== member.memberId)) }, 3500)
      timers.current.add(timer)
    }
  }, [members])
  useEffect(() => {
    const additions = messages.filter(message => !seen.current.has(message.id) && message.type === 'user')
    messages.forEach(message => seen.current.add(message.id))
    if (seen.current.size > 300) seen.current = new Set(messages.map(message => message.id))
    if (!additions.length) return
    setFloating(current => [...current, ...additions].slice(-3))
    additions.forEach(message => {
      const timer = setTimeout(() => { timers.current.delete(timer); setFloating(current => current.filter(item => item.id !== message.id)) }, 3000)
      timers.current.add(timer)
    })
  }, [messages])
  useEffect(() => () => { timers.current.forEach(clearTimeout); timers.current.clear() }, [])
  return <div className={styles.liveOverlay} aria-live="polite" aria-atomic="false">
    {entrants.map(id => {
      const member = members?.[id]
      if (!member?.connected || member.accountPlan !== 'ultra') return null
      return <div key={id} className="flex max-w-full flex-wrap items-center gap-2 rounded-lg border border-rating/40 bg-bg/90 px-3 py-2 text-xs"><MembershipBadge plan="ultra" compact /><span className="min-w-0 break-words">{member.displayName} vừa vào phòng</span></div>
    })}
    <div className={styles.speakers}>{speakers.slice(0, 4).map(member => <div className={`${styles.speaker} max-w-full flex-wrap`} key={member.memberId}>
      <span className={styles.speakerAvatar}>{member.avatar ? <img src={member.avatar} alt="" referrerPolicy="no-referrer" onError={event => { event.currentTarget.style.display = 'none' }} /> : member.displayName.slice(0, 1)}</span>
      <span className="min-w-0 break-words">{member.displayName}</span>
      {(member.accountPlan === 'premium' || member.accountPlan === 'ultra') && <MembershipBadge plan={member.accountPlan} compact />}
      <AudioLines size={16} aria-label="Đang nói" />
    </div>)}</div>
    <div className={styles.floatingMessages}>{floating.map(message => <div className={styles.floatingMessage} key={message.id}><strong>{message.displayName || 'Khách'}</strong><span>{message.text}</span></div>)}</div>
  </div>
}
