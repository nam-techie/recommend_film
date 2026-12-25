import { DeferredContinueWatching } from '@/components/sections/DeferredContinueWatching'
import { HeroSection } from '@/components/sections/HeroSection'
import { MovieSection } from '@/components/sections/MovieSection'
import { Showcase } from '@/components/sections/Showcase'
import { PersonalizedMovieSection } from '@/components/sections/PersonalizedMovieSection'
import { TopicTiles } from '@/components/sections/TopicTiles'
import type { HomePageData } from '@/lib/home-data'

// Each of these rails has its own look on the plans that include it.
const SHOWCASES = { featured: 'depth', korean: 'accordion', chinese: 'flex' } as const

export function HomePage({ data }: { data: HomePageData }) {
  return (
    <div className="pb-8">
      {/* Pulled up so the artwork runs behind the see-through header. */}
      <div className="-mt-16 lg:-mt-[72px]"><HeroSection movies={data.hero} /></div>

      <div className="page-shell mt-6 space-y-10 lg:space-y-14">
        <DeferredContinueWatching />
        <TopicTiles />
        <PersonalizedMovieSection />

        {data.sections.map(({ id, ...section }) => id in SHOWCASES
          ? <Showcase key={id} kind={SHOWCASES[id as keyof typeof SHOWCASES]} {...section} />
          : <MovieSection key={id} {...section} />)}
      </div>
    </div>
  )
}
