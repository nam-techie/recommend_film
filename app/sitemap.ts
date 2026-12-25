import type { MetadataRoute } from 'next'
import { getNavigationData } from '@/lib/navigation-data'

const base = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { genres, countries } = await getNavigationData()
  const paths = ['', '/search', '/genres', '/countries', '/new-releases', '/trending', '/top-rated', '/tv-series', '/watch-party', '/pricing',
    ...genres.map((genre) => `/genre/${genre.slug}`), ...countries.map((country) => `/country/${country.slug}`)]
  return paths.map((path) => ({ url: `${base}${path}` }))
}
