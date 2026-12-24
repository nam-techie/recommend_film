import 'server-only'
import { randomUUID } from 'node:crypto'
import { getDatabase } from 'firebase-admin/database'
import { getFirebaseAdminApp } from './firebase-admin'
import { getUserEntitlement } from './monetization'
import { MonetizationError } from './monetization-error'
import { getPlanCapabilities } from '@/lib/plan-capabilities.mjs'
import { fetchMovieDetail } from '@/lib/api'
import { LIST_LIMIT, LIST_SCAN_SIZE, libraryMovie, matchesSmartRules, parseListInput, validListId, validMovieSlug, type MovieList, type ListPage } from '@/lib/movie-lists'

const failure = (code: string, message: string, status = 400): never => { throw new MonetizationError(code, message, status) }
const db = () => getDatabase(getFirebaseAdminApp())
const root = (uid: string) => db().ref('movieLists/' + uid)
async function allowed(uid: string) {
  return getPlanCapabilities((await getUserEntitlement(uid)).plan).personalization.smartLists
}
function requireId(id: string) {
  if (!validListId(id)) failure('LIST_NOT_FOUND', 'Không tìm thấy danh sách.', 404)
}
function requireSmart(canUse: boolean) {
  if (!canUse) failure('SMART_LIST_LOCKED', 'Smart Lists cần CinePass Plus hoặc Ultra. Danh sách của bạn vẫn được giữ lại.', 403)
}

export async function getOwnLists(uid: string) {
  const canUseSmartLists = await allowed(uid)
  const lists = Object.values((await root(uid).get()).val() || {}) as MovieList[]
  return { canUseSmartLists, lists: lists.sort((a, b) => b.updatedAt - a.updatedAt).map(list => ({ ...list, rules: list.rules || [], movies: list.movies || [], locked: list.kind === 'smart' && !canUseSmartLists })) }
}

export async function saveOwnList(uid: string, raw: unknown, id?: string) {
  if (id) requireId(id)
  let input: ReturnType<typeof parseListInput>
  try { input = parseListInput(raw) } catch (error) { return failure('INVALID_LIST', (error as Error).message) }
  const canUse = await allowed(uid)
  if (input.kind === 'smart') requireSmart(canUse)
  const revision = (raw as { revision?: unknown }).revision
  if (id && (!Number.isSafeInteger(revision) || Number(revision) < 1)) failure('INVALID_REVISION', 'Hãy tải lại danh sách trước khi lưu.')
  // New manual selections must belong to this user's saved library; payload cannot
  // inject arbitrary metadata. Existing saved references survive library removal.
  const existing = id ? (await root(uid).child(id).get()).val() as MovieList | null : null
  if (id && !existing) failure('LIST_NOT_FOUND', 'Danh sách đã bị xóa.', 404)
  if (existing?.kind === 'smart') requireSmart(canUse)
  if (existing && existing.kind !== input.kind) failure('LIST_KIND', 'Không thể đổi loại danh sách.')
  for (const slug of input.movies.filter(slug => !existing?.movies?.includes(slug))) {
    if (!libraryMovie(slug, (await db().ref('watchlists/' + uid + '/' + slug).get()).val())) failure('MOVIE_NOT_SAVED', 'Hãy lưu phim vào thư viện trước khi thêm vào danh sách.')
  }
  if (input.kind === 'smart') requireSmart(await allowed(uid))
  const listId = id || randomUUID(), now = Date.now()
  const list: MovieList = { ...input, id: listId, revision: (existing?.revision || 0) + 1, createdAt: existing?.createdAt || now, updatedAt: now }
  let conflict = false, atLimit = false
  const result = await root(uid).transaction((current: Record<string, MovieList> | null) => {
    conflict = false; atLimit = false
    // RTDB can first invoke the updater with an empty local cache. Returning null
    // lets the server retry with its actual value instead of aborting prematurely.
    if (id && current === null) return null
    const all = current || {}
    if (id && all[id]?.revision !== revision) { conflict = true; return }
    if (!id && Object.keys(all).length >= LIST_LIMIT) { atLimit = true; return }
    return { ...all, [listId]: list }
  })
  if (!result.committed) failure(conflict ? 'LIST_CONFLICT' : 'LIST_LIMIT', conflict ? 'Danh sách đã thay đổi ở thiết bị khác. Hãy tải lại rồi lưu.' : atLimit ? 'Tối đa 20 danh sách riêng.' : 'Chưa lưu được danh sách.', 409)
  if (!result.snapshot.child(listId).exists()) failure('LIST_NOT_FOUND', 'Danh sách đã bị xóa.', 404)
  return list
}

export async function deleteOwnList(uid: string, id: string, revision: number) {
  requireId(id)
  if (!Number.isSafeInteger(revision) || revision < 1) failure('INVALID_REVISION', 'Phiên bản danh sách không hợp lệ.')
  // Cleanup remains available after downgrade.
  const result = await root(uid).child(id).transaction((list: MovieList | null) => !list ? null : list.revision === revision ? null : undefined)
  if (!result.committed) failure('LIST_CONFLICT', 'Danh sách đã thay đổi. Hãy tải lại trước khi xóa.', 409)
}

export async function getLibraryPage(uid: string, after?: string): Promise<ListPage> {
  if (after && !validMovieSlug(after)) failure('INVALID_CURSOR', 'Vị trí tải tiếp không hợp lệ.')
  let query = db().ref('watchlists/' + uid).orderByKey()
  if (after) query = query.startAt(after)
  const snapshot = await query.limitToFirst(LIST_SCAN_SIZE + (after ? 2 : 1)).get()
  // Preserve RTDB order (integer-like keys precede string keys); JS object order
  // or lexicographic comparison is not equivalent to orderByKey pagination.
  const entries: [string, unknown][] = []
  snapshot.forEach(child => { if (child.key && child.key !== after) entries.push([child.key, child.val()]) })
  const scanned = entries.slice(0, LIST_SCAN_SIZE)
  const items = scanned.flatMap(([key, raw]) => { const item = libraryMovie(key, raw); return item ? [item] : [] })
  return { items, scanned: scanned.length, next: entries.length > LIST_SCAN_SIZE ? scanned.at(-1)![0] : null, unavailable: scanned.length - items.length }
}

export async function getOwnListPage(uid: string, id: string, after?: string): Promise<ListPage> {
  requireId(id)
  const canUse = await allowed(uid)
  const list = (await root(uid).child(id).get()).val() as MovieList | null
  if (!list) return failure('LIST_NOT_FOUND', 'Danh sách đã bị xóa.', 404)
  if (list.kind === 'manual') {
    if (after && !validMovieSlug(after)) failure('INVALID_CURSOR', 'Vị trí tải tiếp không hợp lệ.')
    const slugs = (list.movies || []).sort().filter(slug => !after || slug > after)
    const page = slugs.slice(0, LIST_SCAN_SIZE)
    const items = await Promise.all(page.map(async slug => libraryMovie(slug, (await db().ref('watchlists/' + uid + '/' + slug).get()).val())))
    return { items: items.filter(item => item !== null), scanned: page.length, next: slugs.length > LIST_SCAN_SIZE ? page.at(-1)! : null, unavailable: items.filter(item => item === null).length }
  }
  requireSmart(canUse)
  const page = await getLibraryPage(uid, after)
  let unavailable = page.unavailable
  const items: ListPage['items'] = []
  // At most 20 catalog lookups/request, four concurrent; no scan of the whole catalog.
  for (let offset = 0; offset < page.items.length; offset += 4) {
    const batch = await Promise.all(page.items.slice(offset, offset + 4).map(async item => {
      if (!list.rules.some(rule => rule !== 'unwatched')) return matchesSmartRules(item, null, list.rules) ? item : null
      try {
        const detail = await fetchMovieDetail(item.movieSlug, { signal: AbortSignal.timeout(4000) })
        if (!detail.status || detail.movie?.slug !== item.movieSlug) { unavailable++; return null }
        return matchesSmartRules(item, detail.movie, list.rules) ? item : null
      } catch { unavailable++; return null }
    }))
    items.push(...batch.filter(item => item !== null))
  }
  // Do not expose results if entitlement expired during catalog reads.
  requireSmart(await allowed(uid))
  return { ...page, items, unavailable }
}
