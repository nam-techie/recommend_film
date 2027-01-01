'use client'

import { FormEvent, useState } from 'react'
import { getMultiFactorResolver, TotpMultiFactorGenerator, type MultiFactorResolver } from 'firebase/auth'
import { Loader2, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { auth } from '@/lib/firebase'

/** The pending sign-in when Firebase asks for a Google Authenticator code, null for any other error. */
export function totpResolver(error: unknown): MultiFactorResolver | null {
  if (!auth || typeof error !== 'object' || !error || !('code' in error) || error.code !== 'auth/multi-factor-auth-required') return null
  const resolver = getMultiFactorResolver(auth, error as never)
  return resolver.hints.some((hint) => hint.factorId === TotpMultiFactorGenerator.FACTOR_ID) ? resolver : null
}

export function TotpStep({ resolver, onDone, onBack }: { resolver: MultiFactorResolver; onDone?: () => void; onBack: () => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const hint = resolver.hints.find((item) => item.factorId === TotpMultiFactorGenerator.FACTOR_ID)
    if (!hint || code.length !== 6) return
    setBusy(true); setError(null)
    try { await resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code)); onDone?.() }
    catch (next) {
      const failure = typeof next === 'object' && next && 'code' in next ? String(next.code) : ''
      setError(failure === 'auth/invalid-verification-code' ? 'Mã 6 số không đúng hoặc đã hết hạn.' : failure === 'auth/totp-challenge-timeout' ? 'Chờ quá lâu. Hãy quay lại và đăng nhập lần nữa.' : 'Chưa xác minh được mã. Hãy thử lại.')
    } finally { setBusy(false) }
  }
  return <form onSubmit={(event) => void submit(event)} className="space-y-5">
    <p className="rounded-xl border border-accent/25 bg-accent/10 p-4 text-sm leading-6 text-fg-secondary">Mở Google Authenticator và nhập mã 6 số của CineMind.</p>
    <div className="space-y-2"><Label htmlFor="totp-code">Mã xác thực</Label><Input id="totp-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} className="h-14 text-center font-mono text-2xl tracking-[0.35em]" autoFocus /></div>
    {error && <p role="alert" className="rounded-xl border border-bad/25 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
    <Button type="submit" disabled={busy || code.length !== 6} className="h-12 w-full font-semibold">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <><ShieldCheck className="h-4 w-4" />Xác minh</>}</Button>
    <Button type="button" variant="ghost" className="w-full" onClick={onBack}>Quay lại đăng nhập</Button>
  </form>
}
