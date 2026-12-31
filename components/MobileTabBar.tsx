'use client'

import Link from '@/components/AppLink'
import { usePathname } from 'next/navigation'
import { Home, Search, Sparkles, UserRound, Users } from 'lucide-react'

const tabs = [
  ['/', 'Trang chủ', Home],
  ['/search', 'Tìm kiếm', Search],
  ['/watch-party', 'Xem chung', Users],
  ['/ai-recommender', 'Gợi ý', Sparkles],
  ['/account', 'Tôi', UserRound],
] as const

export function MobileTabBar() {
  const pathname = usePathname()
  return (
    <nav aria-label="Điều hướng nhanh" className="site-bar fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <ul className="grid grid-cols-5">
        {tabs.map(([href, label, Icon]) => {
          const active = pathname === href
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? 'page' : undefined} className={`flex h-14 flex-col items-center justify-center gap-1 whitespace-nowrap text-xs font-semibold ${active ? 'text-accent-soft' : 'text-fg-muted'}`}>
                <Icon className="h-5 w-5" aria-hidden />{label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
