import type { MetadataRoute } from 'next'

const base = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
// They read whole sites and send nobody here; on the free Vercel plan their visits use up the monthly CPU.
const HEAVY_CRAWLERS = ['GPTBot', 'ClaudeBot', 'CCBot', 'Bytespider', 'Amazonbot', 'meta-externalagent', 'PerplexityBot', 'AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'PetalBot', 'DataForSeoBot', 'BLEXBot']

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // Filter and page links (?page=…&year=…) combine without end and are rendered on every request.
      { userAgent: '*', allow: '/', disallow: ['/api/', '/admin', '/account', '/search', '/*?'] },
      { userAgent: HEAVY_CRAWLERS, disallow: '/' },
    ],
    sitemap: `${base}/sitemap.xml`,
  }
}
