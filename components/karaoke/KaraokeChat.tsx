'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ChatPanel } from '@/components/ui/RoomChatPanel'
import type { WatchPartyMessage } from '@/lib/watch-party-types'
import styles from './KaraokeStage.module.css'

/** The cinema room's chat, inside the karaoke side panel. */
export function KaraokeChat({ messages, uid, online, connected, muted, send }: { messages: WatchPartyMessage[]; uid: string; online: number; connected: boolean; muted: boolean; send: (text: string) => Promise<unknown> }) {
  const [text, setText] = useState(''), [error, setError] = useState<string | null>(null), [nearEnd, setNearEnd] = useState(true)
  const list = useRef<HTMLDivElement>(null), end = useRef<HTMLDivElement>(null), sending = useRef(false)
  // Moves only the list: scrollIntoView would drag the whole page along on a phone.
  useEffect(() => { if (nearEnd && list.current) list.current.scrollTop = list.current.scrollHeight }, [messages, nearEnd])
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const message = text.trim()
    if (!message || sending.current) return
    sending.current = true; setError(null); setText('')
    try { await send(message) }
    catch (e) { setError((e as Error).message); setText(now => now || message) }
    finally { sending.current = false }
  }
  return <section className={styles.chat} aria-label="Trò chuyện">
    <ChatPanel messages={messages} currentMemberId={uid} userCount={online} isConnected={connected} canChat={!muted} lockedHint="Chat của bạn đang bị khóa" sending={false} message={text} messageError={error} nearChatEnd={nearEnd} chatListRef={list} endRef={end} onMessageChange={setText} onSubmit={event => void submit(event)} onNearEndChange={setNearEnd} />
  </section>
}
