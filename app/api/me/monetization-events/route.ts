import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { recordMonetizationSignal } from '@/lib/server/monetization-events'

export const dynamic = 'force-dynamic'
export async function POST(request: Request) {
  try {
    const user = await requireUser(request)
    const text = await request.text()
    if (text.length > 1024) return NextResponse.json({ error: 'Sự kiện quá lớn.' }, { status: 413 })
    let value: unknown
    try { value = JSON.parse(text) } catch { return NextResponse.json({ error: 'Sự kiện không hợp lệ.' }, { status: 400 }) }
    return NextResponse.json(await recordMonetizationSignal(user.uid, value), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) { return apiError(error, 'Không thể ghi nhận sự kiện.') }
}
