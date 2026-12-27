import Link from '@/components/AppLink'
import { SectionHeading } from '@/components/sections/SectionHeading'
import { MovieImage } from '@/components/ui/MovieImage'
import type { Topic } from '@/lib/topics'

export function TopicTile({ name, href, image, count }: Topic) {
  return (
    <Link href={href} className="group relative flex aspect-[16/10] flex-col justify-end overflow-hidden rounded-lg bg-surface-2 p-3 ring-1 ring-white/[0.07] transition-shadow hover:ring-accent/60 sm:p-4">
      {image && <MovieImage src={image} alt="" fill sizes="(max-width: 640px) 46vw, 300px" className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-105" />}
      <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/10" />
      <span className="relative font-display text-base font-bold leading-tight text-white sm:text-lg">{name}</span>
      {count > 0 && <span className="relative mt-0.5 text-xs text-white/75">{count.toLocaleString('vi-VN')} phim</span>}
    </Link>
  )
}

export function TopicTiles({ topics }: { topics: Topic[] }) {
  if (!topics.length) return null
  return (
    <section>
      <SectionHeading title="Xem theo thể loại" href="/genres" />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {topics.map((topic) => <li key={topic.href}><TopicTile {...topic} /></li>)}
      </ul>
    </section>
  )
}
