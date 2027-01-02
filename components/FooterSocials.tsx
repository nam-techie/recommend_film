'use client'

import dynamic from 'next/dynamic'
import { Github, Instagram, Linkedin, Mail, MessageCircle, Music2 } from 'lucide-react'
import { useNearViewport } from '@/hooks/useShowcase'

const GlassIcons = dynamic(() => import('@/components/effects/GlassIcons'), { ssr: false })

const socialLinks = [
  { href: 'https://github.com/nam-techie', label: 'GitHub', icon: Github, color: 'graphite' },
  { href: 'https://www.linkedin.com/in/nam-ph%C6%B0%C6%A1ng-4a3503309', label: 'LinkedIn', icon: Linkedin, color: 'blue' },
  { href: 'https://www.instagram.com/pwanm.ie?igsh=MXVzdTltMjlhN3dxeA==', label: 'Instagram', icon: Instagram, color: 'pink' },
  { href: 'https://www.threads.com/@pwanm.ie', label: 'Threads', icon: MessageCircle, color: 'graphite' },
  { href: 'https://open.spotify.com/user/317shpyjqyc7fn3nxgonfaaa7hqe', label: 'Spotify', icon: Music2, color: 'green' },
  { href: 'mailto:nam.dpwork04@gmail.com', label: 'Email', icon: Mail, color: 'purple' },
]

const items = socialLinks.map(({ icon: Icon, href, ...rest }) => ({ ...rest, href, icon: <Icon aria-hidden />, target: href.startsWith('http') ? '_blank' : undefined }))

export function FooterSocials() {
  const [ref, near] = useNearViewport()
  // Fixed height: the icons arrive late and must not move the page.
  return <div ref={ref} className="mt-6 h-20 w-fit">{near && <GlassIcons items={items} columns={6} size={44} gap={14} tilt={12} />}</div>
}
