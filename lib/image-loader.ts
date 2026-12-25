'use client'

/**
 * Loader tuỳ chỉnh cho next/image.
 *
 *  - Ảnh nội bộ (/poster-fallback.svg, /icons/...) → trả nguyên, không đụng tới.
 *  - Ảnh TMDB → xin thẳng kho ảnh của họ đúng cỡ cần, không tốn CPU máy chủ mình.
 *  - Ảnh remote khác → đi qua /api/img để resize về đúng cỡ hiển thị.
 *
 * Đổi hành vi bằng NEXT_PUBLIC_IMAGE_PROXY:
 *    'self'   (mặc định) — dùng /api/img (không tốn quota Vercel)
 *    'none'   — phục vụ thẳng ảnh gốc (chỉ để debug; poster gốc nặng ~1MB)
 */
const MODE = process.env.NEXT_PUBLIC_IMAGE_PROXY || 'self'
const TMDB = 'https://image.tmdb.org/t/p/'

const fromTmdb = (src: string, size: string) => TMDB + size + src.slice(src.indexOf('/', TMDB.length))
const proxied = (src: string, width: number, quality = 72) => `/api/img?u=${encodeURIComponent(src)}&w=${width}&q=${quality}`

export default function imageLoader({ src, width, quality }: { src: string; width: number; quality?: number }) {
  if (!src.startsWith('http')) return src
  if (src.startsWith(TMDB)) return fromTmdb(src, width <= 192 ? 'w185' : width <= 384 ? 'w300' : width <= 828 ? 'w780' : 'w1280')
  if (MODE === 'none') return src
  return proxied(src, width, quality)
}

/** For WebGL, which may only read pictures from our own address: TMDB sends no permission header. */
export function sameOriginImage(src: string, width: number) {
  if (!src.startsWith('http')) return src
  return src.startsWith(TMDB) ? proxied(fromTmdb(src, 'w1280'), 1280) : proxied(src, width)
}
