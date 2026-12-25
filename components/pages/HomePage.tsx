import { CountryRails } from '@/components/sections/CountryRails'
import { DeferredContinueWatching } from '@/components/sections/DeferredContinueWatching'
import { HeroSection } from '@/components/sections/HeroSection'
import { MovieSection } from '@/components/sections/MovieSection'
import { Showcase } from '@/components/sections/Showcase'
import { PersonalizedMovieSection } from '@/components/sections/PersonalizedMovieSection'
import { TopicTiles } from '@/components/sections/TopicTiles'
import type { HomePageData } from '@/lib/home-data'

export function HomePage({ data }: { data: HomePageData }) {
  return (
    <div className="pb-8">
      {/* Pulled up so the artwork runs behind the see-through header. */}
      <div className="-mt-16 lg:-mt-[72px]"><HeroSection movies={data.hero} /></div>

      <div className="page-shell mt-8 space-y-12 lg:space-y-16">
        <DeferredContinueWatching />
        <Showcase kind="accordion" title="Phim chiếu rạp" href="/search?type=phim-chieu-rap" movies={data.cinema} layout="wide" />
        <MovieSection title="Top 10 điểm cao" subtitle="Trong những phim chiếu rạp vừa cập nhật" href="/top-rated" movies={data.top} layout="ranked" />
        <TopicTiles topics={data.topics} />
        <PersonalizedMovieSection />
        <CountryRails rows={data.countries} />
        <MovieSection title="Phim Việt Nam" href="/country/viet-nam" movies={data.vietnamese} />
        <Showcase kind="depth" title="Anime và hoạt hình" href="/search?type=hoat-hinh" movies={data.anime} />
        <MovieSection title="Mới cập nhật" href="/search" movies={data.latest} />
      </div>
    </div>
  )
}
