import 'server-only'
import { NextResponse } from 'next/server'
import { getDatabase } from 'firebase-admin/database'
import { getFirebaseAdminApp } from './firebase-admin'
import { MonetizationError } from './monetization-error'

export const listJson = (value: unknown) => NextResponse.json(value, { headers: { 'Cache-Control': 'private, no-store' } })
export async function listRequestBody(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) throw new MonetizationError('INVALID_BODY', 'Thiếu dữ liệu danh sách.')
  const chunks: Uint8Array[] = []; let size = 0
  try {
    for (;;) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.byteLength
      if (size > 65536) { await reader.cancel(); throw new MonetizationError('BODY_TOO_LARGE', 'Dữ liệu danh sách quá lớn.', 413) }
      chunks.push(part.value)
    }
  } finally { reader.releaseLock() }
  const bytes = new Uint8Array(size); let offset = 0
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length }
  try { return JSON.parse(new TextDecoder().decode(bytes)) as unknown }
  catch { throw new MonetizationError('INVALID_BODY', 'Dữ liệu JSON không hợp lệ.') }
}
export async function limitListRequest(uid: string) {
  const minute = Math.floor(Date.now() / 60000)
  const result = await getDatabase(getFirebaseAdminApp()).ref('movieListRate/' + uid).transaction((current: { minute: number; count: number } | null) => {
    const count = current?.minute === minute ? current.count : 0
    if (count >= 60) return
    return { minute, count: count + 1 }
  })
  if (!result.committed) throw new MonetizationError('LIST_RATE_LIMIT', 'Bạn thao tác quá nhanh. Hãy thử lại sau một phút.', 429)
}
