import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/server/firebase-admin'
import { getLiveSnapshot } from '@/lib/server/admin-live'
import { apiError } from '@/lib/server/api-response'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try { await requireOwner(request); return NextResponse.json(await getLiveSnapshot(), { headers: { 'Cache-Control': 'no-store' } }) }
  catch (error) { return apiError(error, 'Không tải được danh sách trực tuyến.') }
}
