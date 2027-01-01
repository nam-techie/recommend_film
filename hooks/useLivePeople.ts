'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/components/auth/AuthProvider'
import type { LiveSnapshot } from '@/lib/admin-live'

/** Who is here right now. Pauses while the tab is in the background. */
export function useLivePeople(everyMs: number) {
  const { user } = useAuth()
  const [data, setData] = useState<LiveSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    if (!user || document.visibilityState !== 'visible') return
    try {
      const response = await fetch('/api/admin/live', { headers: { Authorization: `Bearer ${await user.getIdToken()}` }, cache: 'no-store' })
      const payload = await response.json().catch(() => ({})) as LiveSnapshot & { error?: string }
      if (!response.ok) throw new Error(payload.error)
      setData(payload); setError(null)
    } catch (next) { setError(next instanceof Error && next.message ? next.message : 'Mất kết nối, đang thử lại.') }
  }, [user])
  useEffect(() => {
    void load()
    const timer = window.setInterval(() => void load(), everyMs)
    const resume = () => void load()
    document.addEventListener('visibilitychange', resume)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', resume) }
  }, [everyMs, load])
  return { data, error, reload: load }
}
