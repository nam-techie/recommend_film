import { NextResponse } from 'next/server'
import { requireAdmin, usedSecondFactor } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'

export const dynamic = 'force-dynamic'

/** Answers even without the code, so an admin can be told what is missing and set the authenticator up. */
export async function GET(request: Request) {
  try { return NextResponse.json({ mfa: usedSecondFactor(await requireAdmin(request, false)) }, { headers: { 'Cache-Control': 'no-store' } }) }
  catch (error) { return apiError(error, 'Không kiểm tra được quyền quản trị.') }
}
