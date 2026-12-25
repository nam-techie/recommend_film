'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CinemaSeatSnapshot } from '@/lib/cinema-layout'

// Visual prototype only. These seats never impersonate server reservations.
export function useCinemaPreviewSeat(roomId: string, memberId?: string) {
  const key = `cinema_preview_seat:${roomId}:${memberId || ''}`
  const [choice, setChoice] = useState<{ key: string; seatId: string } | null>(null)
  useEffect(() => {
    if (!roomId || !memberId) return
    try {
      const seatId = sessionStorage.getItem(key)
      if (seatId && /^[A-H][1-4]$/.test(seatId)) setChoice({ key, seatId })
    } catch { /* The preview also works when browser storage is unavailable. */ }
  }, [key, roomId, memberId])
  const seatId = choice?.key === key ? choice.seatId : null
  const snapshot = useMemo<CinemaSeatSnapshot>(() => ({ revision: 0, capacity: 32, seats: seatId && memberId ? { [seatId]: memberId } : {} }), [seatId, memberId])
  const confirm = useCallback(async (nextSeat: string) => {
    if (!memberId || !/^[A-H][1-4]$/.test(nextSeat)) return { ok: false, code: 'INVALID_SEAT' }
    setChoice({ key, seatId: nextSeat })
    try { sessionStorage.setItem(key, nextSeat) } catch { /* Session state is enough for the current preview. */ }
    return { ok: true }
  }, [key, memberId])
  const clear = useCallback(() => {
    setChoice(null)
    try { sessionStorage.removeItem(key) } catch { /* No persisted selection to remove. */ }
  }, [key])
  return { snapshot, confirm, clear }
}
