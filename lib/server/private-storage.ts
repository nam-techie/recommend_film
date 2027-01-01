import 'server-only'

import { getDatabase } from 'firebase-admin/database'
import sharp from 'sharp'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'
import { MonetizationError } from '@/lib/server/monetization-error'

// Firebase Storage needs a paid plan and this project has no bucket, so pictures sit in the server-only part of the database.
// shortcut: fine for a few small pictures a day, move them to a bucket if they pass a few hundred MB.
const fileRef = (objectPath: string) => getDatabase(getFirebaseAdminApp()).ref(`support/files/${Buffer.from(objectPath).toString('base64url')}`)

export async function storePrivateScreenshot(objectPath: string, file: File, maxBytes = 1_500_000) {
  if (!file.type.startsWith('image/') || file.size <= 0 || file.size > 6_000_000) throw new MonetizationError('INVALID_IMAGE', 'Ảnh phải nhỏ hơn 6MB và đúng định dạng hình ảnh.', 400)
  let output: Buffer
  try {
    output = await sharp(Buffer.from(await file.arrayBuffer()), { failOn: 'error' }).rotate().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true }).webp({ quality: 75 }).toBuffer()
  } catch { throw new MonetizationError('INVALID_IMAGE', 'Không thể xử lý ảnh đã gửi.', 400) }
  if (output.byteLength > maxBytes) throw new MonetizationError('IMAGE_TOO_LARGE', 'Ảnh sau khi nén vẫn vượt quá 1,5MB.', 400)
  const metadata = await sharp(output).metadata()
  await fileRef(objectPath).set({ data: output.toString('base64'), createdAt: Date.now() })
  return { objectPath, width: metadata.width || 0, height: metadata.height || 0, size: output.byteLength, mime: 'image/webp' as const }
}

export async function downloadPrivateFile(objectPath: string) {
  const data = (await fileRef(objectPath).child('data').get()).val()
  if (typeof data !== 'string') throw new MonetizationError('FILE_NOT_FOUND', 'Không tìm thấy ảnh đính kèm.', 404)
  return Buffer.from(data, 'base64')
}

export async function deletePrivateFile(objectPath?: string) {
  if (!objectPath) return
  await fileRef(objectPath).remove()
}
