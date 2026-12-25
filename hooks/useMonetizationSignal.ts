'use client'
import { useCallback, useRef } from 'react'
import { useAuth } from '@/components/auth/AuthProvider'
import type { ClientMonetizationEvent, MonetizationContext } from '@/lib/monetization-events'

export function useMonetizationSignal() {
  const { user } = useAuth()
  const sent = useRef(new Set<string>())
  return useCallback((event: ClientMonetizationEvent, context: MonetizationContext) => {
    if (!user || document.visibilityState !== 'visible' || typeof crypto.randomUUID !== 'function') return
    const key = `${user.uid}:${event}:${context}`
    if (sent.current.has(key)) return
    sent.current.add(key)
    const id = crypto.randomUUID()
    void user.getIdToken().then(token => fetch('/api/me/monetization-events', {
      method: 'POST', keepalive: true, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, event, context }),
    })).catch(() => undefined)
  }, [user])
}
