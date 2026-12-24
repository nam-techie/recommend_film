import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { getOwnMovieDna } from '@/lib/server/movie-dna'

export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  try {
    const identity = await requireUser(request)
    return NextResponse.json(await getOwnMovieDna(identity.uid), { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) { return apiError(error, 'Không thể tải Movie DNA. Hãy thử lại sau.') }
}
