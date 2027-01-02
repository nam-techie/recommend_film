import { NextResponse } from 'next/server'
import { getDashboard } from '@/lib/server/admin-dashboard'
import { requireAdmin } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try { await requireAdmin(request); return NextResponse.json(await getDashboard(), { headers: { 'Cache-Control': 'no-store' } }) }
  catch (error) { return apiError(error, 'Không thể tải dashboard quản trị.') }
}
