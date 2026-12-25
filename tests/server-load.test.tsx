import { render } from '@testing-library/react'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const prefetch = vi.hoisted(() => vi.fn())
vi.mock('next/link', () => ({ default: ({ prefetch: value, children, href }: { prefetch?: boolean; children: React.ReactNode; href: string }) => { prefetch(value); return <a href={href}>{children}</a> } }))
import Link from '@/components/AppLink'
import robots from '@/app/robots'
import { GET as image } from '@/app/api/img/route'

const files = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? files(join(folder, entry.name)) : [join(folder, entry.name)])

// Each of these once multiplied the calls a visit makes; together they used up a month of free Vercel CPU.
describe('work the site gives the server', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('does not load pages nobody opened, and every link goes through the wrapper', () => {
    render(<Link href="/movie/a">A</Link>)
    expect(prefetch).toHaveBeenCalledWith(false)
    const direct = [...files('components'), ...files('app')].filter((file) => file.endsWith('.tsx') && !file.endsWith('AppLink.tsx') && /from ['"]next\/link['"]/.test(readFileSync(file, 'utf8')))
    expect(direct).toEqual([])
  })

  it('keeps crawlers away from endless filter pages', () => {
    const rules = [robots().rules].flat()
    expect(rules[0].disallow).toContain('/*?')
    expect(rules[1]).toMatchObject({ disallow: '/' })
  })

  it('resizes only addresses the site makes and lets the CDN remember a missing poster', async () => {
    const upstream = vi.fn(async () => new Response(null, { status: 404 }))
    vi.stubGlobal('fetch', upstream)
    const poster = encodeURIComponent('https://phimimg.com/a.jpg')
    for (const query of [`u=${poster}&w=193&q=72`, `u=${poster}&w=192&q=71`, `u=${poster}&w=192&q=72&x=1`, `u=${poster}`]) expect((await image(new Request(`http://localhost/api/img?${query}`))).status).toBe(400)
    expect(upstream).not.toHaveBeenCalled()
    const missing = await image(new Request(`http://localhost/api/img?u=${poster}&w=192&q=72`))
    expect(missing.status).toBe(302)
    expect(missing.headers.get('location')).toBe('https://phimimg.com/a.jpg')
    expect(missing.headers.get('cache-control')).toContain('s-maxage=86400')
  })
})
