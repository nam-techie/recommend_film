import QRCode from 'qrcode'
import imageLoader from '@/lib/image-loader'
import { metric, planName, rows } from '@/lib/share-card-artwork'
import type { AccountPlan } from '@/lib/plan-capability-types'
import type { ShareCardContext } from '@/lib/profile'

// Laid out on 640 x 900, painted larger so it stays sharp on dense screens.
const WIDTH = 640, HEIGHT = 900, DENSITY = 1.6
export const CARD_LOOKS: Record<AccountPlan, { from: string; to: string; accent: string; badge: string }> = {
  normal: { from: '#1b2030', to: '#0b0d14', accent: '#98a1b8', badge: '#98a1b8' },
  premium: { from: '#2a1b4a', to: '#0f0c1c', accent: '#a78bfa', badge: '#e879f9' },
  ultra: { from: '#33204f', to: '#110e1c', accent: '#a78bfa', badge: '#facc15' },
}

const load = (src: string) => new Promise<HTMLImageElement | null>((resolve) => {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.onload = () => resolve(image)
  image.onerror = () => resolve(null) // a blocked picture must not break the card
  image.src = src
})

async function blankCard(plan: AccountPlan) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH * DENSITY
  canvas.height = HEIGHT * DENSITY
  const context = canvas.getContext('2d')!
  context.scale(DENSITY, DENSITY)
  const font = getComputedStyle(document.body).fontFamily || 'sans-serif'
  await document.fonts?.ready
  const look = CARD_LOOKS[plan]
  const background = context.createLinearGradient(WIDTH, 0, 0, HEIGHT)
  background.addColorStop(0, look.from)
  background.addColorStop(1, look.to)
  context.fillStyle = background
  context.fillRect(0, 0, WIDTH, HEIGHT)
  const text = (value: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = 'left', maxWidth?: number) => {
    context.font = `${weight} ${size}px ${font}`
    context.fillStyle = color
    context.textAlign = align
    context.fillText(value, x, y, maxWidth)
    return context.measureText(value).width
  }
  /** Fills the box like CSS `object-fit: cover`, clipped to the current path. */
  const cover = (image: HTMLImageElement, x: number, y: number, width: number, height: number) => {
    const scale = Math.max(width / image.width, height / image.height)
    context.drawImage(image, x + (width - image.width * scale) / 2, y + (height - image.height * scale) / 2, image.width * scale, image.height * scale)
  }
  const avatar = async (src: string | null | undefined, name: string, x: number, y: number, radius: number) => {
    const photo = src ? await load(src) : null
    context.save()
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    context.fillStyle = 'rgba(255,255,255,0.12)'
    context.fill()
    context.clip()
    if (photo) cover(photo, x - radius, y - radius, radius * 2, radius * 2)
    else text((name.trim()[0] || 'C').toUpperCase(), x, y + radius * 0.34, radius * 0.9, 700, '#f8fafc', 'center')
    context.restore()
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    context.lineWidth = 3
    context.strokeStyle = look.accent
    context.stroke()
  }
  return { canvas, context, look, text, cover, avatar }
}

/** The side with the code: scan it to open the public profile. */
export async function drawMembershipCard({ plan, name, handle, avatar, link, hint }: { plan: AccountPlan; name: string; handle: string; avatar?: string | null; link: string; hint: string }) {
  const card = await blankCard(plan)
  card.text('CineMind', 320, 150, 52, 700, '#f8fafc', 'center')
  card.text(planName(plan).toUpperCase(), 320, 198, 28, 700, card.look.badge, 'center')
  await card.avatar(avatar, name, 320, 318, 86)
  card.text(name.slice(0, 24), 320, 466, 40, 700, '#f8fafc', 'center', 560)
  card.text(handle, 320, 508, 28, 500, 'rgba(248,250,252,0.7)', 'center', 560)
  const code = await load(await QRCode.toDataURL(link, { margin: 2, width: 280 }))
  if (code) card.context.drawImage(code, 185, 538, 270, 270)
  card.text(hint, 320, 858, 26, 500, 'rgba(248,250,252,0.7)', 'center')
  return card.canvas.toDataURL('image/png')
}

/** The other side: the Studio card in short, with lettering that stays readable at the size it hangs. */
export async function drawSummaryCard({ profile, plan, activity, favoriteMovies }: ShareCardContext) {
  const { canvas, context, look, text, cover, avatar } = await blankCard(plan)
  const muted = 'rgba(248,250,252,0.65)'

  await avatar(profile.avatar, profile.displayName, 532, 206, 128)
  const brand = text('Cine', 44, 152, 40, 700, '#f8fafc')
  text('Mind', 44 + brand, 152, 40, 700, look.accent)

  const names = rows(profile.displayName, 13)
  names.forEach((row, index) => text(row, 44, 246 + index * 52, 48, 700, '#f8fafc', 'left', 340))
  let y = 246 + (names.length - 1) * 52 + 44
  text(`@${profile.username}`, 44, y, 30, 600, look.accent, 'left', 340)

  y = 372
  context.font = `700 28px ${getComputedStyle(document.body).fontFamily}`
  const badgeWidth = context.measureText(planName(plan)).width + 48
  context.beginPath()
  context.roundRect(44, y, badgeWidth, 54, 27)
  context.lineWidth = 2
  context.strokeStyle = look.badge
  context.stroke()
  text(planName(plan), 68, y + 37, 28, 700, look.badge)
  if (Number.isFinite(profile.createdAt)) text(`Từ ${new Intl.DateTimeFormat('vi-VN', { month: '2-digit', year: 'numeric' }).format(profile.createdAt)}`, 596, y + 37, 28, 500, muted, 'right', 552 - badgeWidth - 20)

  context.fillStyle = 'rgba(255,255,255,0.14)'
  context.fillRect(44, 456, 552, 2)
  const stats = [[metric(activity.moviesOpened), 'phim'], [metric(activity.episodesWatched), 'tập'], [metric(activity.watchHours, true), 'giờ xem']]
  stats.forEach(([value, label], index) => {
    text(value, 136 + index * 184, 530, 60, 700, '#f8fafc', 'center', 170)
    text(label, 136 + index * 184, 570, 28, 500, muted, 'center')
  })

  const genres = rows(profile.favoriteGenres.slice(0, 3).join(' · '), 34)
  genres.forEach((row, index) => text(row, 320, (genres.length > 1 ? 622 : 638) + index * 36, 28, 600, '#e2e8f0', 'center', 552))

  // Ticket stub: a tear line with a notch at each edge.
  context.setLineDash([12, 11])
  context.lineWidth = 3
  context.strokeStyle = 'rgba(255,255,255,0.28)'
  context.beginPath()
  context.moveTo(30, 688)
  context.lineTo(610, 688)
  context.stroke()
  context.setLineDash([])
  context.fillStyle = '#05060a'
  for (const x of [0, WIDTH]) { context.beginPath(); context.arc(x, 688, 22, 0, Math.PI * 2); context.fill() }

  const movies = favoriteMovies.slice(0, 3)
  const posters = await Promise.all(movies.map((movie) => movie.poster ? load(imageLoader({ src: movie.poster, width: 256 })) : null))
  text(movies.length ? 'Phim yêu thích' : 'Vé thành viên', 44, 764, 30, 700, '#f8fafc')
  text('Bấm thẻ để', 44, 814, 28, 500, muted)
  text('xem mã QR', 44, 848, 28, 500, muted)
  movies.forEach((movie, index) => {
    context.save()
    context.translate(372 + index * 86 + (3 - movies.length) * 43, 796)
    context.rotate((index - (movies.length - 1) / 2) * 0.14)
    context.beginPath()
    context.roundRect(-60, -84, 120, 168, 14)
    context.fillStyle = '#1a1b28'
    context.fill()
    context.save()
    context.clip()
    const poster = posters[index]
    if (poster) cover(poster, -60, -84, 120, 168)
    else rows(movie.title, 9, 3).forEach((row, line) => text(row, 0, -20 + line * 28, 22, 600, '#f8fafc', 'center', 108))
    context.restore()
    context.lineWidth = 3
    context.strokeStyle = look.accent
    context.stroke()
    context.restore()
  })
  return canvas.toDataURL('image/png')
}
