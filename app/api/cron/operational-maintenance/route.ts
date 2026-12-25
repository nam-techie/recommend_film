import { NextResponse } from 'next/server'
import { runOperationalMaintenance } from '@/lib/server/operational-maintenance'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET?.trim()
  if (!expected || request.headers.get('authorization') !== `Bearer ${expected}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try { return NextResponse.json(await runOperationalMaintenance()) }
  catch (error) {
    console.error('operational_maintenance_failed', { message: error instanceof Error ? error.message : 'unknown' })
    return NextResponse.json({ error: 'Maintenance job failed' }, { status: 500 })
  }
}
