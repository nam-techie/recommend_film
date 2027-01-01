import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { answerMessageRequest, sendStrangerMessage } from '@/lib/server/message-requests'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try { return NextResponse.json(await sendStrangerMessage(await requireUser(request), await request.json())) }
  catch (error) { return apiError(error, 'Chưa gửi được tin nhắn.') }
}

export async function PATCH(request: Request) {
  try { return NextResponse.json(await answerMessageRequest((await requireUser(request)).uid, await request.json())) }
  catch (error) { return apiError(error, 'Chưa cập nhật được tin nhắn chờ.') }
}
