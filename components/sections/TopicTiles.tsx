import Link from '@/components/AppLink'
import { ArrowRight } from 'lucide-react'

const topics = [
  ['Hành động', '/genre/hanh-dong', 'from-rose-600 to-orange-500'],
  ['Cổ trang', '/genre/co-trang', 'from-amber-700 to-yellow-600'],
  ['Kinh dị', '/genre/kinh-di', 'from-red-900 to-rose-700'],
  ['Tình cảm', '/genre/tinh-cam', 'from-pink-600 to-rose-400'],
  ['Hàn Quốc', '/country/han-quoc', 'from-sky-700 to-indigo-600'],
  ['Âu Mỹ', '/country/au-my', 'from-emerald-700 to-teal-600'],
] as const

export function TopicTiles() {
  return (
    <section aria-labelledby="topics-heading">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 id="topics-heading" className="text-title-2 text-fg">Bạn đang quan tâm gì?</h2>
        <Link href="/genres" className="flex min-h-11 items-center gap-1 text-sm font-semibold text-fg-secondary hover:text-accent-soft">Tất cả thể loại <ArrowRight className="h-4 w-4" aria-hidden /></Link>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {topics.map(([name, href, colors]) => (
          <li key={href}>
            <Link href={href} className={`group flex h-24 flex-col justify-end rounded-lg bg-gradient-to-br p-4 transition-transform hover:brightness-110 motion-safe:hover:-translate-y-1 sm:h-28 ${colors}`}>
              <span className="font-display text-lg font-bold text-fg drop-shadow">{name}</span>
              <span className="flex items-center gap-1 text-xs font-semibold text-fg/85">Xem phim <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" aria-hidden /></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
