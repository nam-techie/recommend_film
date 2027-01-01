import { limitToLast, onValue, push, query, ref, serverTimestamp, set, update } from 'firebase/database'
import { auth, database } from '@/lib/firebase'
import { conversationPath, MESSAGE_LIMIT, type ChatPeer, type DirectMessage, type InboxEntry, type MessageRequest } from '@/lib/friend-chat-types'
import type { DirectoryProfile } from '@/lib/account-types'

const HISTORY = 60

export interface ChatState { inbox: Record<string, InboxEntry>; readAt: Record<string, number>; peers: Record<string, ChatPeer>; requests: Record<string, MessageRequest> }
export const EMPTY_CHAT: ChatState = { inbox: {}, readAt: {}, peers: {}, requests: {} }

export function watchInbox(uid: string, onChange: (state: ChatState) => void) {
  if (!database) return () => undefined
  const db = database
  let state = EMPTY_CHAT
  const watch = (key: keyof ChatState, path: string) => onValue(ref(db, path), (snapshot) => { state = { ...state, [key]: snapshot.val() || {} }; onChange(state) }, () => undefined)
  const stops = [watch('inbox', `directInbox/${uid}`), watch('readAt', `users/${uid}/chatRead`), watch('peers', `directPeers/${uid}`), watch('requests', `directRequests/${uid}`)]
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

async function messagesApi<T>(method: 'POST' | 'PATCH', body: object) {
  const token = await auth?.currentUser?.getIdToken()
  if (!token) throw new Error('Bạn cần đăng nhập để nhắn tin.')
  const response = await fetch('/api/me/messages', { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
  const payload = await response.json().catch(() => ({})) as T & { error?: string }
  if (!response.ok) throw new Error(payload.error || 'Chưa gửi được tin nhắn.')
  return payload
}
/** The server counts these, so the limit holds whatever the browser does. */
export const sendStrangerMessage = (to: string, text: string) => messagesApi<{ left: number | null }>('POST', { to, text })
export const answerMessageRequest = (from: string, action: 'accept' | 'delete' | 'block') => messagesApi('PATCH', { from, action })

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
export const openFriendChat = (peer?: DirectoryProfile) => window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: peer }))
export function onOpenFriendChat(listener: (peer?: DirectoryProfile) => void) {
  const handle = (event: Event) => listener((event as CustomEvent<DirectoryProfile | undefined>).detail)
  window.addEventListener(OPEN_EVENT, handle)
  return () => window.removeEventListener(OPEN_EVENT, handle)
}
