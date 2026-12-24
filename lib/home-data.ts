import 'server-only'

import {
  fetchActionMovies,
  fetchAnimeMovies,
  fetchChineseMovies,
  fetchFeaturedMovies,
  fetchGenres,
  fetchKoreanMovies,
  fetchMovieDetail,
  fetchNewMovies,
  fetchUSUKMovies,
  fetchVietnameseMovies,
  type Genre,
  type Movie,
} from '@/lib/api'
import { getPublicHomeContent } from '@/lib/server/content'
import type { ContentMovieSnapshot } from '@/lib/content'

export interface HomeMovieSection {
  id: string
  title: string
  subtitle: string
  href: string
  movies: Movie[]
  ranked?: boolean
}

export interface HomePageData {
  hero: Movie[]
  sections: HomeMovieSection[]
  genres: Genre[]
}

async function safeMovies(load: () => Promise<Movie[]>): Promise<Movie[]> {
  try {
    return (await load()).filter((movie) => movie?.slug && movie?.poster_url && movie?.name)
  } catch (error) {
    console.error('Unable to load home movie section', error)
    return []
  }
}

// Only what MovieCard and HeroSection read: everything here is serialized into the page HTML.
function toCard({ _id, slug, name, origin_name, year, poster_url, thumb_url, episode_current, quality, time, tmdb, content, category }: Movie, withContent = false): Movie {
  return {
    _id, slug, name, origin_name, year, poster_url, thumb_url, episode_current, quality,
    ...(tmdb?.vote_average ? { tmdb: { vote_average: tmdb.vote_average } } : {}),
    ...(withContent ? { time, category: category?.slice(0, 3), content: content?.replace(/<[^>]*>/g, '').slice(0, 300) } : {}),
  } as Movie
}

// A title shows up in one rail only; earlier rails win.
export function uniqueRails(sections: HomeMovieSection[], size = 12): HomeMovieSection[] {
  const seen = new Set<string>()
  return sections.map((section) => {
    const movies = section.movies.filter((movie) => !seen.has(movie.slug)).slice(0, size)
    for (const movie of movies) seen.add(movie.slug)
    return { ...section, movies: movies.map((movie) => toCard(movie)) }
  })
}

// Ratings with a handful of votes are noise, so require a minimum before ranking.
export function topRated(movies: Movie[], size = 10, minVotes = 50): Movie[] {
  const bySlug = new Map(movies.filter((movie) => (movie.tmdb?.vote_count || 0) >= minVotes).map((movie) => [movie.slug, movie]))
  return [...bySlug.values()].sort((a, b) => (b.tmdb?.vote_average || 0) - (a.tmdb?.vote_average || 0)).slice(0, size)
}

export async function getHomePageData(): Promise<HomePageData> {
  const latestPromise = safeMovies(async () => (await fetchNewMovies(1)).items || [])

  const editorialPromise = getPublicHomeContent().catch(() => ({ generatedAt: Date.now(), collections: [] }))

  const [latest, featuredFallback, korean, chinese, usuk, vietnamese, action, anime, genres, editorial] = await Promise.all([
    latestPromise,
    safeMovies(async () => (await fetchFeaturedMovies(1)).items || []),
    safeMovies(async () => (await fetchKoreanMovies(1, 24)).data?.items || []),
    safeMovies(async () => (await fetchChineseMovies(1, 24)).data?.items || []),
    safeMovies(async () => (await fetchUSUKMovies(1, 24)).data?.items || []),
    safeMovies(async () => (await fetchVietnameseMovies(1, 24)).data?.items || []),
    safeMovies(async () => (await fetchActionMovies(1, 24)).data?.items || []),
    safeMovies(async () => (await fetchAnimeMovies(1, 24)).data?.items || []),
    fetchGenres().catch((error) => {
      console.error('Unable to load genres', error)
      return []
    }),
    editorialPromise,
  ])

  const toMovie = (movie: ContentMovieSnapshot): Movie => ({
    _id: movie.providerId || movie.slug, name: movie.title, slug: movie.slug, origin_name: movie.originalTitle,
    type: 'series', poster_url: movie.poster, thumb_url: movie.thumbnail, is_copyright: false, sub_docquyen: false,
    chieurap: false, time: '', episode_current: movie.episodeLabel, quality: '', lang: '', year: movie.year || 0,
    category: movie.genres.map((name) => ({ id: name, name, slug: name.toLocaleLowerCase('vi-VN').replace(/\s+/g, '-') })), country: [],
  })
  const editorialFeatured = editorial.collections.find((collection) => collection.placement === 'featured_rail')
  const editorialHero = editorial.collections.find((collection) => collection.placement === 'hero')
  const featured = editorialFeatured?.movies.map(toMovie) || featuredFallback

  const heroBase = editorialHero?.movies.map(toMovie).slice(0, 5) || latest.slice(0, 5)
  const hero = await Promise.all(
    heroBase.map(async (movie) => {
      try {
        return (await fetchMovieDetail(movie.slug)).movie
      } catch {
        return movie
      }
    }),
  )

  return {
    hero: hero.map((movie) => toCard(movie, true)),
    genres: genres.slice(0, 12),
    sections: uniqueRails([
      { id: 'top', title: 'Top 10 điểm cao', subtitle: 'Xếp theo điểm TMDB trong các phim đang cập nhật', href: '/top-rated', ranked: true, movies: topRated([...featured, ...latest, ...korean, ...chinese, ...usuk, ...vietnamese, ...action, ...anime]) },
      { id: 'featured', title: 'Phim nổi bật', subtitle: 'Những lựa chọn đáng xem lúc này', href: '/top-rated', movies: featured },
      { id: 'korean', title: 'Phim Hàn Quốc mới', subtitle: 'K-Drama được cập nhật liên tục', href: '/country/han-quoc', movies: korean },
      { id: 'chinese', title: 'Phim Trung Quốc mới', subtitle: 'Cổ trang, hiện đại và những câu chuyện cuốn hút', href: '/country/trung-quoc', movies: chinese },
      { id: 'usuk', title: 'Phim Âu Mỹ', subtitle: 'Điện ảnh và series quốc tế nổi bật', href: '/country/au-my', movies: usuk },
      { id: 'vietnamese', title: 'Phim Việt Nam', subtitle: 'Những câu chuyện gần gũi, giàu cảm xúc', href: '/country/viet-nam', movies: vietnamese },
      { id: 'action', title: 'Phim hành động', subtitle: 'Gay cấn, tốc độ và kịch tính', href: '/genre/hanh-dong', movies: action },
      { id: 'anime', title: 'Anime mới nhất', subtitle: 'Thế giới hoạt hình đầy màu sắc', href: '/genre/hoat-hinh', movies: anime },
      { id: 'latest', title: 'Mới phát hành', subtitle: 'Các phim vừa được cập nhật', href: '/new-releases', movies: latest },
    ]),
  }
}
