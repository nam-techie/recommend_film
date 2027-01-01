import { NextResponse } from 'next/server'
import { getAttention } from '@/lib/server/admin-dashboard'
import { requireAdmin } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try { await requireAdmin(request); return NextResponse.json({ items: await getAttention() }, { headers: { 'Cache-Control': 'no-store' } }) }
  catch (error) { return apiError(error, 'Không tải được việc cần xử lý.') }
}
