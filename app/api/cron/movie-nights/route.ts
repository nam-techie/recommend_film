import { NextResponse } from 'next/server'
import { runNightSchedules } from '@/lib/server/movie-night-schedule'
export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try { const result = await runNightSchedules(); return NextResponse.json(result, { status: result.failed ? 503 : 200 }) }
  catch { return NextResponse.json({ error: 'Schedule processing failed' }, { status: 503 }) }
}
