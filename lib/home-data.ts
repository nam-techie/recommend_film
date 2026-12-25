import 'server-only'

import {
  fetchAnimeMovies,
  fetchChineseMovies,
  fetchKoreanMovies,
  fetchMovieDetail,
  fetchMovieStills,
  fetchNewMovies,
  fetchTheaterMovies,
  fetchUSUKMovies,
  fetchVietnameseMovies,
  getImageUrl,
  hasOwnPicture,
  movieScore,
  type CategoryApiResponse,
  type Movie,
} from '@/lib/api'
import { getPublicHomeContent } from '@/lib/server/content'
import type { ContentMovieSnapshot } from '@/lib/content'
import type { Topic } from '@/lib/topics'

export interface HomePageData {
  hero: Movie[]
  cinema: Movie[]
  top: Movie[]
  topics: Topic[]
  countries: Array<{ title: string; href: string; movies: Movie[] }>
  vietnamese: Movie[]
  anime: Movie[]
  latest: Movie[]
}

const HOME_TOPICS = [['Hành động', 'hanh-dong'], ['Tình cảm', 'tinh-cam'], ['Kinh dị', 'kinh-di'], ['Viễn tưởng', 'vien-tuong'], ['Hài hước', 'hai-huoc'], ['Cổ trang', 'co-trang']] as const

async function safeMovies(load: () => Promise<Movie[]>): Promise<Movie[]> {
  try {
    return (await load()).filter((movie) => movie?.slug && movie?.poster_url && movie?.name)
  } catch (error) {
    console.error('Unable to load home movie section', error)
    return []
  }
}

const listOf = (load: () => Promise<CategoryApiResponse>) => safeMovies(async () => (await load()).data?.items || [])

// Only what the cards and the banner read: everything here is serialized into the page HTML.
export function toCard(movie: Movie, withContent = false): Movie {
  const { _id, slug, name, origin_name, year, poster_url, thumb_url, episode_current, quality, time, tmdb, imdb, content, category } = movie
  const score = movieScore(movie)
  return {
    _id, slug, name, origin_name, year, poster_url, thumb_url, episode_current, quality, category: category?.slice(0, 3),
    ...(score?.source === 'IMDb' ? { imdb } : score ? { tmdb } : {}),
    ...(withContent ? { time, content: content?.replace(/<[^>]*>/g, '').slice(0, 300) } : {}),
  } as Movie
}

/** A title shows up in one list only; earlier lists win, and nothing from `taken` comes back. */
export function uniqueRails(lists: Movie[][], size = 12, taken: Movie[] = []): Movie[][] {
  const seen = new Set(taken.map((movie) => movie.slug))
  return lists.map((list) => {
    const movies = list.filter((movie) => !seen.has(movie.slug)).slice(0, size)
    for (const movie of movies) seen.add(movie.slug)
    return movies.map((movie) => toCard(movie))
  })
}

/** Best first. Films without a trustworthy score are left out rather than ranked by a handful of votes. */
export function topRated(movies: Movie[], size = 10): Movie[] {
  const score = (movie: Movie) => movieScore(movie)?.value || 0
  const bySlug = new Map(movies.filter(score).map((movie) => [movie.slug, movie]))
  return [...bySlug.values()].sort((a, b) => score(b) - score(a)).slice(0, size)
}

/** Films worth the front page: liked, and not filmed off a cinema screen. */
export function bannerPicks(cinema: Movie[], size = 8): Movie[] {
  return cinema.filter((movie) => movie.quality !== 'CAM' && (movieScore(movie)?.value || 0) >= 7).slice(0, size)
}

/** One film picture per genre, taken from lists the page has loaded anyway. */
export function homeTopics(movies: Movie[]): Topic[] {
  const used = new Set<string>()
  return HOME_TOPICS.flatMap(([name, slug]) => {
    const movie = movies.find((item) => hasOwnPicture(item) && !used.has(item.slug) && item.category?.some((category) => category.slug === slug))
    if (!movie) return []
    used.add(movie.slug)
    return [{ name, href: `/genre/${slug}`, image: getImageUrl(movie.thumb_url), count: 0 }]
  })
}

async function banner(editorial: Movie[], cinema: Movie[], latest: Movie[]): Promise<Movie[]> {
  const picks = await Promise.all(bannerPicks(cinema).map(async (movie) => ({ movie, still: (await fetchMovieStills(movie.slug))[0] })))
  const withStill = picks.filter((pick) => pick.still)
  const chosen = [...editorial.map((movie) => ({ movie, still: '' })), ...withStill, ...picks.filter((pick) => !pick.still)]
  const five = (chosen.length ? chosen : latest.map((movie) => ({ movie, still: '' }))).slice(0, 5)
  return Promise.all(five.map(async ({ movie, still }) => {
    const [detail, stills] = await Promise.all([
      fetchMovieDetail(movie.slug).then((answer) => answer.movie).catch(() => movie),
      still ? [still] : fetchMovieStills(movie.slug),
    ])
    // Lists carry the IMDb votes, the film's own page does not always.
    return toCard({ ...detail, imdb: movie.imdb || detail.imdb, tmdb: movie.tmdb || detail.tmdb, thumb_url: stills[0] || detail.thumb_url || movie.thumb_url }, true)
  }))
}

const fromEditor = (movie: ContentMovieSnapshot): Movie => ({
  _id: movie.providerId || movie.slug, name: movie.title, slug: movie.slug, origin_name: movie.originalTitle,
  type: 'series', poster_url: movie.poster, thumb_url: movie.thumbnail, is_copyright: false, sub_docquyen: false,
  chieurap: false, time: '', episode_current: movie.episodeLabel, quality: '', lang: '', year: movie.year || 0,
  category: movie.genres.map((name) => ({ id: name, name, slug: name.toLocaleLowerCase('vi-VN').replace(/\s+/g, '-') })), country: [],
})

export async function getHomePageData(): Promise<HomePageData> {
  const [cinema, korean, chinese, usuk, vietnamese, anime, latest, editorial] = await Promise.all([
    listOf(() => fetchTheaterMovies()),
    listOf(() => fetchKoreanMovies(1, 24)),
    listOf(() => fetchChineseMovies(1, 24)),
    listOf(() => fetchUSUKMovies(1, 24)),
    listOf(() => fetchVietnameseMovies(1, 24)),
    listOf(() => fetchAnimeMovies(1, 24)),
    safeMovies(async () => (await fetchNewMovies(1)).items || []),
    getPublicHomeContent().catch(() => ({ generatedAt: Date.now(), collections: [] })),
  ])
  const chosenByEditor = (placement: string) => editorial.collections.find((collection) => collection.placement === placement)?.movies.map(fromEditor) || []

  const hero = await banner(chosenByEditor('hero'), cinema, latest)
  const top = topRated(cinema)
  const [cinemaRail, koreanRail, chineseRail, usukRail, vietnameseRail, animeRail, latestRail] = uniqueRails(
    [[...chosenByEditor('featured_rail'), ...cinema], korean, chinese, usuk, vietnamese, anime, latest], 12, [...hero, ...top])

  return {
    hero,
    cinema: cinemaRail,
    top: top.map((movie) => toCard(movie)),
    topics: homeTopics([...cinema, ...korean, ...chinese, ...usuk, ...vietnamese, ...latest]),
    countries: [
      { title: 'Phim Hàn Quốc', href: '/country/han-quoc', movies: koreanRail },
      { title: 'Phim Trung Quốc', href: '/country/trung-quoc', movies: chineseRail },
      { title: 'Phim Âu Mỹ', href: '/country/au-my', movies: usukRail },
    ],
    vietnamese: vietnameseRail,
    anime: animeRail,
    latest: latestRail,
  }
}
