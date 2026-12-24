'use client'
import { useCallback, useEffect, useRef } from 'react'
import type { User } from 'firebase/auth'
export type NightApi = <T>(path: string, body?: unknown) => Promise<T>
export class NightRequestError extends Error { constructor(message: string, public status: number) { super(message) } }
export function useNightApi(user: Pick<User, 'uid' | 'getIdToken'>): NightApi {
  const requests = useRef(new Set<AbortController>())
  useEffect(() => () => { for (const request of requests.current) request.abort(); requests.current.clear() }, [])
  return useCallback(async <T,>(path: string, body?: unknown): Promise<T> => {
    const controller = new AbortController(); requests.current.add(controller)
    const timeout = window.setTimeout(() => controller.abort(), 25000)
    try {
      const token = await user.getIdToken(); controller.signal.throwIfAborted()
      const response = await fetch('/api/me/movie-nights' + path, { method: body === undefined ? 'GET' : 'POST', signal: controller.signal,
        cache: 'no-store', headers: { Authorization: 'Bearer ' + token, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
      const value = await response.json(); controller.signal.throwIfAborted()
      if (!response.ok) throw new NightRequestError(value.error || 'Chưa hoàn tất thao tác nhóm phim.', response.status)
      return value as T
    } catch (error) {
      if (controller.signal.aborted) throw new NightRequestError(body === undefined
        ? 'Tải nhóm quá lâu. Hãy thử tải lại.'
        : 'Chưa nhận được phản hồi; thao tác có thể đã lưu. Hãy tải lại nhóm trước khi gửi lại.', 408)
      throw error
    } finally { window.clearTimeout(timeout); requests.current.delete(controller) }
  }, [user.uid, user.getIdToken])
}
