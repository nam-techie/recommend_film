import { NextResponse } from 'next/server'
import { getEffectivePlanCatalog } from '@/lib/server/plan-catalog'

export const dynamic = 'force-dynamic'

export async function GET() {
  const catalog = await getEffectivePlanCatalog()
  const plans = Object.values(catalog)
  // Same for everyone, so the CDN answers. Checkout reads the price again on the server.
  const fallback = plans.some((plan) => plan.source === 'fallback_unavailable')
  return NextResponse.json({ plans }, { headers: { 'Cache-Control': fallback ? 'no-store' : 'public, max-age=0, s-maxage=60, stale-while-revalidate=240' } })
}
