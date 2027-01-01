
'use client'

import { FormEvent, useState } from 'react'
import Link from '@/components/AppLink'
import { AtSign, Check, Loader2, Mail, MessageCircle, Search, UserPlus, X } from 'lucide-react'
import { AccountAvatar } from '@/components/account/AccountAvatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAccount } from '@/hooks/useAccount'
import { useAuth } from '@/components/auth/AuthProvider'
import { DirectoryProfile } from '@/lib/account-types'
import { getProfileByUsername, normalizeUsername } from '@/lib/account-service'
import { lookupProfileByEmail } from '@/lib/social-api'
import { openFriendChat } from '@/lib/friend-chat'
import { cn } from '@/lib/utils'

type SearchMode = 'username' | 'email'
type SearchState = 'idle' | 'loading' | 'found' | 'empty' | 'error'

export function FriendSearchPanel() {
  const account = useAccount()
  const { getIdToken, user } = useAuth()
  const [mode, setMode] = useState<SearchMode>('username')
  const [username, setUsername] = useState('')
  const [gmailName, setGmailName] = useState('')
  const [customEmail, setCustomEmail] = useState('')
  const [customDomain, setCustomDomain] = useState(false)
  const [state, setState] = useState<SearchState>('idle')
  const [result, setResult] = useState<DirectoryProfile | null>(null)
  const [error, setError] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  const resetResult = () => { setState('idle'); setResult(null); setError('') }
  const switchMode = (next: SearchMode) => { setMode(next); resetResult() }
  const email = customDomain ? customEmail.trim().toLowerCase() : `${gmailName.trim().toLowerCase()}@gmail.com`
  const valid = mode === 'username' ? normalizeUsername(username.replace(/^@/, '')).length >= 3 : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!valid || state === 'loading') return
    setState('loading'); setResult(null); setError('')
    try {
      const profile = mode === 'username'
        ? await getProfileByUsername(username.replace(/^@/, ''))
        : (await lookupProfileByEmail(email, (await getIdToken()) || '')).profile || null
      if (!profile) { setState('empty'); return }
      setResult(profile); setState('found')
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Không thể tìm người dùng.')
      setState('error')
    }
  }

  const relationAction = async () => {
    if (!result || !account.profile || result.uid === account.profile.uid || actionLoading) return
    setActionLoading(true)
    setError('')
    try {
      if (account.friends[result.uid]) return
      if (account.friendRequests[result.uid]) await account.answerFriend(account.friendRequests[result.uid], true)
      else if (account.sentFriendRequests[result.uid]) await account.cancelFriend(result.uid)
      else await account.requestFriend(result)
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Không thể cập nhật lời mời kết bạn.')
    } finally {
      setActionLoading(false)
    }
  }

  const relation = result ? account.friends[result.uid] ? 'friend' : account.friendRequests[result.uid] ? 'incoming' : account.sentFriendRequests[result.uid] ? 'outgoing' : result.uid === user?.uid ? 'self' : 'none' : 'none'

  return <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="font-semibold text-fg">Tìm bạn mới</h2><p className="mt-1 text-xs text-fg-muted">Tìm theo tên người dùng hoặc email của bạn ấy.</p></div>
      <div className="flex rounded-xl bg-black/30 p-1">
        <button type="button" onClick={() => switchMode('username')} className={cn('flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs', mode === 'username' ? 'bg-accent-strong text-fg' : 'text-fg-secondary')}><AtSign className="h-3.5 w-3.5" />Tên người dùng</button>
        <button type="button" onClick={() => switchMode('email')} className={cn('flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs', mode === 'email' ? 'bg-accent-strong text-fg' : 'text-fg-secondary')}><Mail className="h-3.5 w-3.5" />Email</button>
      </div>
    </div>
    <form onSubmit={submit} className="mt-4 flex flex-col gap-2 sm:flex-row">
      {mode === 'username' ? <Input value={username} onChange={(event) => { setUsername(event.target.value); resetResult() }} maxLength={25} placeholder="Ví dụ: @phuongnam" autoComplete="off" /> : customDomain ? <Input value={customEmail} onChange={(event) => { setCustomEmail(event.target.value); resetResult() }} type="email" placeholder="ban@example.com" autoComplete="off" /> : <div className="flex min-w-0 flex-1 overflow-hidden rounded-md border border-input bg-background"><input value={gmailName} onChange={(event) => { setGmailName(event.target.value.replace(/[@\s]/g, '')); resetResult() }} className="min-w-0 flex-1 bg-transparent px-3 text-sm outline-none" placeholder="tenemail" autoComplete="off" /><span className="flex items-center border-l border-white/10 bg-white/5 px-3 text-sm text-fg-secondary">@gmail.com</span></div>}
      {mode === 'email' && <Button type="button" variant="ghost" onClick={() => { setCustomDomain((value) => !value); resetResult() }} className="shrink-0 text-xs">{customDomain ? 'Dùng Gmail' : 'Email khác'}</Button>}
      <Button type="submit" disabled={!valid || state === 'loading'} className="shrink-0">{state === 'loading' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}Tìm</Button>
    </form>
    {state === 'empty' && <p className="mt-4 rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-fg-secondary">Không tìm thấy tài khoản phù hợp.</p>}
    {state === 'error' && <p role="alert" className="mt-4 rounded-xl border border-bad/30 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
    {state === 'found' && result && <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-3">
      <AccountAvatar name={result.displayName} src={result.avatar} className="h-12 w-12 text-xs" />
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-fg">{result.displayName}</p><Link href={`/u/${result.username}`} className="text-xs text-accent-soft hover:underline">@{result.username} · Xem hồ sơ</Link></div>
      {relation !== 'self' && <Button size="icon" variant="ghost" aria-label={`Nhắn tin cho ${result.displayName}`} onClick={() => openFriendChat(result)}><MessageCircle className="h-4 w-4" aria-hidden /></Button>}
      {relation !== 'self' && <Button size="sm" disabled={relation === 'friend' || actionLoading} variant={relation === 'outgoing' ? 'outline' : 'default'} onClick={() => void relationAction()}>{actionLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : relation === 'friend' || relation === 'incoming' ? <Check className="h-4 w-4" /> : relation === 'outgoing' ? <X className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}{relation === 'friend' ? 'Đã là bạn' : relation === 'incoming' ? 'Chấp nhận' : relation === 'outgoing' ? 'Hủy lời mời' : 'Kết bạn'}</Button>}
      {relation === 'self' && <span className="text-xs text-fg-muted">Đây là bạn</span>}
    </div>}
    {state === 'found' && error && <p role="alert" className="mt-3 rounded-xl border border-bad/30 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
  </section>
}
