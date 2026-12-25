import QRCode from 'qrcode'
import { metric, planName } from '@/lib/share-card-artwork'
import type { AccountPlan } from '@/lib/plan-capability-types'
import type { ShareCardContext } from '@/lib/profile'

// Laid out on 640 x 900, painted larger so it stays sharp on dense screens.
// It hangs at about a third of that size: lettering under 32 units cannot be read.
const WIDTH = 640, HEIGHT = 900, DENSITY = 1.6, MIDDLE = WIDTH / 2, TEAR = 592
const LOOKS: Record<AccountPlan, { from: string; to: string; accent: string; ring: [string, string] }> = {
  normal: { from: '#232a3d', to: '#0c0f18', accent: '#aeb8d0', ring: ['#dbe2f2', '#6b7690'] },
  premium: { from: '#33205e', to: '#0f0b1e', accent: '#c4b5fd', ring: ['#f0abfc', '#7c3aed'] },
  ultra: { from: '#33204f', to: '#0f0b1a', accent: '#c4b5fd', ring: ['#fde68a', '#d97706'] },
}

export interface MembershipCard {
  plan: AccountPlan
  name: string
  handle: string
  avatar?: string | null
  link: string
  activity?: ShareCardContext['activity']
  genres?: string[]
}

const load = (src: string) => new Promise<HTMLImageElement | null>((resolve) => {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.onload = () => resolve(image)
  image.onerror = () => resolve(null) // a blocked picture must not break the card
  image.src = src
})

/** Both sides share this: background, wordmark, tear line, and a hint to turn the card over. */
async function blankCard({ plan, name, handle }: MembershipCard, photo: HTMLImageElement | null, hint: string) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH * DENSITY
  canvas.height = HEIGHT * DENSITY
  const context = canvas.getContext('2d')!
  context.scale(DENSITY, DENSITY)
  const look = LOOKS[plan], page = getComputedStyle(document.body)
  const body = page.fontFamily || 'sans-serif', display = `${page.getPropertyValue('--font-display') || body}, sans-serif`
  // Vietnamese letters live in their own font file, which a canvas does not wait for by itself.
  await Promise.all([document.fonts?.load(`800 56px ${display}`, `CineMind ${name}`), document.fonts?.load(`600 34px ${body}`, `${handle} phim tập giờ ${hint}`)]).catch(() => {})

  const text = (value: string, x: number, y: number, size: number, color: string, { weight = 600, heading = false, maxWidth = 540 } = {}) => {
    context.font = `${weight} ${size}px ${heading ? display : body}`
    // Long names shrink instead of being squeezed out of shape.
    const width = context.measureText(value).width
    if (width > maxWidth) context.font = `${weight} ${size * maxWidth / width}px ${heading ? display : body}`
    context.textAlign = 'center'
    context.fillStyle = color
    context.fillText(value, x, y)
  }
  const cover = (image: HTMLImageElement, x: number, y: number, width: number, height: number) => {
    const scale = Math.max(width / image.width, height / image.height)
    context.drawImage(image, x + (width - image.width * scale) / 2, y + (height - image.height * scale) / 2, image.width * scale, image.height * scale)
  }

  const background = context.createLinearGradient(0, 0, 0, HEIGHT)
  background.addColorStop(0, look.from)
  background.addColorStop(1, look.to)
  context.fillStyle = background
  context.fillRect(0, 0, WIDTH, HEIGHT)
  // The member's own picture, out of focus, tints the upper half: same layout, different light for everyone.
  if (photo) {
    context.save()
    context.globalAlpha = 0.5
    context.filter = 'blur(60px) saturate(1.5)'
    cover(photo, -80, -120, WIDTH + 160, TEAR + 60)
    context.restore()
    const fade = context.createLinearGradient(0, 0, 0, TEAR)
    fade.addColorStop(0, `${look.from}66`)
    fade.addColorStop(1, look.to)
    context.fillStyle = fade
    context.fillRect(0, 0, WIDTH, TEAR)
    context.fillStyle = look.to
    context.fillRect(0, TEAR, WIDTH, HEIGHT - TEAR)
  }

  text('CineMind', MIDDLE, 146, 38, '#f8fafc', { weight: 800, heading: true })

  context.setLineDash([14, 12])
  context.lineWidth = 3
  context.strokeStyle = 'rgba(255,255,255,0.3)'
  context.beginPath()
  context.moveTo(44, TEAR)
  context.lineTo(WIDTH - 44, TEAR)
  context.stroke()
  context.setLineDash([])
  context.fillStyle = '#05060a'
  for (const x of [0, WIDTH]) { context.beginPath(); context.arc(x, TEAR, 24, 0, Math.PI * 2); context.fill() }

  text(hint, MIDDLE, 856, 32, 'rgba(248,250,252,0.6)', { weight: 500 })
  return { canvas, context, look, text, cover }
}

/** Google serves tiny avatars unless asked for a larger one. */
const loadAvatar = (src?: string | null) => src ? load(src.replace(/=s\d+-c$/, '=s400-c')) : null

/** Front: who you are, and what you have watched when the numbers are known. */
export async function drawProfileSide(card: MembershipCard) {
  const photo = await loadAvatar(card.avatar)
  const { canvas, context, look, text, cover } = await blankCard(card, photo, 'Bấm để xem mã QR')
  const y = 288, radius = 102

  const ring = context.createLinearGradient(MIDDLE - radius, y - radius, MIDDLE + radius, y + radius)
  ring.addColorStop(0, look.ring[0])
  ring.addColorStop(1, look.ring[1])
  const circle = (size: number) => { context.beginPath(); context.arc(MIDDLE, y, size, 0, Math.PI * 2) }
  circle(radius + 14)
  context.lineWidth = 7
  context.strokeStyle = ring
  context.stroke()
  context.save()
  circle(radius)
  context.fillStyle = look.from
  context.fill()
  context.clip()
  if (photo) cover(photo, MIDDLE - radius, y - radius, radius * 2, radius * 2)
  else text((Array.from(card.name.trim())[0] || 'C').toUpperCase(), MIDDLE, y + 35, 98, '#f8fafc', { weight: 800, heading: true })
  context.restore()

  // The plan sits on the ring like a seal.
  const plan = planName(card.plan)
  context.font = `700 32px ${getComputedStyle(document.body).fontFamily}`
  const width = context.measureText(plan).width + 52
  context.beginPath()
  context.roundRect(MIDDLE - width / 2, y + radius - 12, width, 56, 28)
  context.fillStyle = ring
  context.fill()
  text(plan, MIDDLE, y + radius + 27, 32, card.plan === 'premium' ? '#ffffff' : '#1c1303', { weight: 700 })

  text(card.name, MIDDLE, 500, 54, '#f8fafc', { weight: 800, heading: true })
  text(card.handle, MIDDLE, 547, 34, look.accent)

  if (card.activity) {
    const stats = [[metric(card.activity.moviesOpened), 'phim'], [metric(card.activity.episodesWatched), 'tập'], [metric(card.activity.watchHours, true), 'giờ']]
    stats.forEach(([value, label], index) => {
      const x = MIDDLE + (index - 1) * 180
      text(value, x, 680, 60, '#f8fafc', { weight: 800, heading: true, maxWidth: 160 })
      text(label, x, 722, 34, 'rgba(248,250,252,0.65)', { weight: 500 })
    })
  } else text('Thành viên CineMind', MIDDLE, 700, 40, '#f8fafc')
  // Only whole genres: as many as one line holds.
  const genres = (card.genres || []).reduce((line, genre) => !line ? genre : `${line} · ${genre}`.length <= 28 ? `${line} · ${genre}` : line, '')
  if (genres) text(genres, MIDDLE, 784, 34, look.accent)
  return canvas.toDataURL('image/png')
}

/** Back: scan it to open the public profile. */
export async function drawCodeSide(card: MembershipCard) {
  const { canvas, context, look, text } = await blankCard(card, await loadAvatar(card.avatar), 'Bấm để lật lại')
  context.beginPath()
  context.roundRect(MIDDLE - 178, 182, 356, 356, 32)
  context.fillStyle = '#ffffff'
  context.fill()
  const code = await load(await QRCode.toDataURL(card.link, { margin: 0, width: 512 }))
  if (code) context.drawImage(code, MIDDLE - 152, 208, 304, 304)
  text(card.name, MIDDLE, 678, 48, '#f8fafc', { weight: 800, heading: true })
  text(card.handle, MIDDLE, 726, 34, look.accent)
  text('Quét để xem hồ sơ', MIDDLE, 784, 34, 'rgba(248,250,252,0.8)')
  return canvas.toDataURL('image/png')
}
