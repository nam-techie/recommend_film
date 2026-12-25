import { NextResponse } from 'next/server'
import { requireAdminPermission } from '@/lib/server/firebase-admin'
import { getAdminUserPreferences } from '@/lib/server/admin-user-preferences'
import { apiError } from '@/lib/server/api-response'

export const dynamic = 'force-dynamic'
export async function GET(request: Request, { params }: { params: { uid: string } }) {
  try {
    await requireAdminPermission(request, 'analytics.read')
    return NextResponse.json(await getAdminUserPreferences(params.uid), { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) { return apiError(error, 'Không thể tải sở thích người dùng.') }
}
