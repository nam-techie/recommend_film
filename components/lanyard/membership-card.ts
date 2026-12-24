import QRCode from 'qrcode'
import type { AccountPlan } from '@/lib/plan-capability-types'

const LOOKS: Record<AccountPlan, { name: string; from: string; to: string; accent: string }> = {
  normal: { name: 'CinePass', from: '#1b2030', to: '#0b0d14', accent: '#98a1b8' },
  premium: { name: 'CinePass Plus', from: '#2a1b4a', to: '#0d0a18', accent: '#c4a5ff' },
  ultra: { name: 'CinePass Ultra', from: '#4a1052', to: '#12060f', accent: '#f5c451' },
}

const load = (src: string) => new Promise<HTMLImageElement | null>((resolve) => {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.onload = () => resolve(image)
  image.onerror = () => resolve(null) // a blocked avatar must not break the card
  image.src = src
})

/** Draws the face of the hanging membership card and returns it as a data URL. */
export async function drawMembershipCard({ plan, name, handle, avatar, link }: { plan: AccountPlan; name: string; handle: string; avatar?: string | null; link: string }) {
  const look = LOOKS[plan]
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 900
  const context = canvas.getContext('2d')!
  const font = getComputedStyle(document.body).fontFamily || 'sans-serif'
  await document.fonts?.ready

  const background = context.createLinearGradient(0, 0, 640, 900)
  background.addColorStop(0, look.from)
  background.addColorStop(1, look.to)
  context.fillStyle = background
  context.fillRect(0, 0, 640, 900)

  context.textAlign = 'center'
  context.fillStyle = '#f8fafc'
  context.font = `800 52px ${font}`
  context.fillText('CineMind', 320, 150)
  context.fillStyle = look.accent
  context.font = `700 28px ${font}`
  context.fillText(look.name.toUpperCase(), 320, 198)

  context.save()
  context.beginPath()
  context.arc(320, 340, 90, 0, Math.PI * 2)
  context.clip()
  const photo = avatar ? await load(avatar) : null
  if (photo) context.drawImage(photo, 230, 250, 180, 180)
  else {
    context.fillStyle = 'rgba(255,255,255,0.12)'
    context.fillRect(230, 250, 180, 180)
    context.fillStyle = '#f8fafc'
    context.font = `800 80px ${font}`
    context.fillText((name.trim()[0] || 'C').toUpperCase(), 320, 370)
  }
  context.restore()

  context.fillStyle = '#f8fafc'
  context.font = `800 40px ${font}`
  context.fillText(name.slice(0, 24), 320, 500, 560)
  context.fillStyle = 'rgba(248,250,252,0.65)'
  context.font = `500 28px ${font}`
  context.fillText(handle, 320, 542, 560)

  const code = await load(await QRCode.toDataURL(link, { margin: 2, width: 240 }))
  if (code) context.drawImage(code, 210, 590, 220, 220)

  return canvas.toDataURL('image/png')
}
