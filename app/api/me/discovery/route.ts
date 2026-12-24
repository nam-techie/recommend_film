import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { MonetizationError } from '@/lib/server/monetization-error'
import { discoverMovies } from '@/lib/server/discovery'
export const dynamic = 'force-dynamic'

async function readInput(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) throw new MonetizationError('DISCOVERY_INPUT', 'Thiếu yêu cầu tìm phim.')
  const chunks: Uint8Array[] = []; let size = 0
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > 4096) { await reader.cancel(); throw new MonetizationError('DISCOVERY_INPUT', 'Yêu cầu quá dài.', 413) }
      chunks.push(chunk.value)
    }
  } finally { reader.releaseLock() }
  const data = new Uint8Array(size); let offset = 0
  for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length }
  try { return JSON.parse(new TextDecoder().decode(data)) as unknown }
  catch { throw new MonetizationError('DISCOVERY_INPUT', 'Dữ liệu yêu cầu không hợp lệ.') }
}

export async function POST(request: Request) {
  try {
    const { uid } = await requireUser(request)
    return NextResponse.json(await discoverMovies(uid, await readInput(request)), { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) { return apiError(error, 'Chưa tìm được phim. Hãy thử lại.') }
}
