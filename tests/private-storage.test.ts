// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'
import sharp from 'sharp'

const rows = vi.hoisted(() => new Map<string, Record<string, unknown>>())
vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/firebase-admin', () => ({ getFirebaseAdminApp: () => ({}) }))
vi.mock('firebase-admin/database', () => ({ getDatabase: () => ({ ref: (path: string) => {
  if (/[.#$[\]]/.test(path)) throw new Error('Invalid database path')
  return { set: async (value: Record<string, unknown>) => { rows.set(path, value) }, remove: async () => { rows.delete(path) }, child: (key: string) => ({ get: async () => ({ val: () => rows.get(path)?.[key] ?? null }) }) }
} }) }))
import { deletePrivateFile, downloadPrivateFile, storePrivateScreenshot } from '@/lib/server/private-storage'

beforeEach(() => rows.clear())

it('keeps a picture, gives it back and deletes it', async () => {
  const png = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: '#d946ef' } }).png().toBuffer()
  const stored = await storePrivateScreenshot('feedback/an/1.webp', new File([new Uint8Array(png)], 'a.png', { type: 'image/png' }))
  expect(stored).toMatchObject({ width: 1280, height: 640, mime: 'image/webp' })
  expect((await sharp(await downloadPrivateFile(stored.objectPath)).metadata()).format).toBe('webp')
  await deletePrivateFile(stored.objectPath)
  await expect(downloadPrivateFile(stored.objectPath)).rejects.toThrow('Không tìm thấy ảnh')
})
