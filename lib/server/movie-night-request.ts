import 'server-only'
import { NextResponse } from 'next/server'
import { MonetizationError } from './monetization-error'
export const nightJson = (value: unknown) => NextResponse.json(value, { headers: { 'Cache-Control': 'private, no-store' } })
export async function nightBody(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) throw new MonetizationError('NIGHT_INPUT', 'Thiếu dữ liệu thao tác.')
  const chunks: Uint8Array[] = []; let size = 0
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > 4096) { await reader.cancel(); throw new MonetizationError('NIGHT_INPUT', 'Dữ liệu quá dài.', 413) }
      chunks.push(chunk.value)
    }
  } finally { reader.releaseLock() }
  const data = new Uint8Array(size); let offset = 0
  for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length }
  try { return JSON.parse(new TextDecoder().decode(data)) as unknown }
  catch { throw new MonetizationError('NIGHT_INPUT', 'Dữ liệu JSON không hợp lệ.') }
}
