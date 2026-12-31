import { limitToLast, onValue, push, query, ref, serverTimestamp, set, update } from 'firebase/database'
import { database } from '@/lib/firebase'
import { conversationPath, type DirectMessage, type InboxEntry } from '@/lib/friend-chat-types'
import type { DirectoryProfile } from '@/lib/account-types'

export const MESSAGE_LIMIT = 500
const HISTORY = 60

export function watchInbox(uid: string, onChange: (inbox: Record<string, InboxEntry>, readAt: Record<string, number>) => void) {
  if (!database) return () => undefined
  let inbox: Record<string, InboxEntry> = {}, readAt: Record<string, number> = {}
  const stops = [
    onValue(ref(database, `directInbox/${uid}`), (snapshot) => { inbox = snapshot.val() || {}; onChange(inbox, readAt) }, () => undefined),
    onValue(ref(database, `users/${uid}/chatRead`), (snapshot) => { readAt = snapshot.val() || {}; onChange(inbox, readAt) }, () => undefined),
  ]
  return () => stops.forEach((stop) => stop())
}

export function watchConversation(uid: string, friendUid: string, onChange: (messages: DirectMessage[]) => void, onError: () => void) {
  if (!database) { onError(); return () => undefined }
  return onValue(query(ref(database, `directMessages/${conversationPath(uid, friendUid)}`), limitToLast(HISTORY)), (snapshot) => {
    const messages: DirectMessage[] = []
    snapshot.forEach((child) => { messages.push({ ...child.val(), id: child.key! }) })
    onChange(messages)
  }, onError)
}

export async function sendDirectMessage(uid: string, friendUid: string, value: string) {
  const text = value.trim().slice(0, MESSAGE_LIMIT)
  if (!database || !text) return
  const path = `directMessages/${conversationPath(uid, friendUid)}`
  const entry = { from: uid, text: text.slice(0, 100), at: serverTimestamp() }
  await update(ref(database), {
    [`${path}/${push(ref(database, path)).key}`]: { from: uid, text, at: serverTimestamp() },
    [`directInbox/${uid}/${friendUid}`]: entry,
    [`directInbox/${friendUid}/${uid}`]: entry,
  })
}

export const markConversationRead = (uid: string, friendUid: string, at: number) =>
  database ? set(ref(database, `users/${uid}/chatRead/${friendUid}`), at).catch(() => undefined) : undefined

/** The film on screen, so the chat can offer to invite a friend to it. */
export interface ChatMovie { slug: string; title: string; poster?: string; watchTogether?: (friend: DirectoryProfile) => void }
let chatMovie: ChatMovie | null = null
const listeners = new Set<() => void>()
export function setChatMovie(movie: ChatMovie | null) { chatMovie = movie; listeners.forEach((listener) => listener()) }
export const getChatMovie = () => chatMovie
export const onChatMovie = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

const OPEN_EVENT = 'cinemind:open-chat'
export const openFriendChat = (friendUid?: string) => window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: friendUid }))
export function onOpenFriendChat(listener: (friendUid?: string) => void) {
  const handle = (event: Event) => listener((event as CustomEvent<string | undefined>).detail)
  window.addEventListener(OPEN_EVENT, handle)
  return () => window.removeEventListener(OPEN_EVENT, handle)
}
