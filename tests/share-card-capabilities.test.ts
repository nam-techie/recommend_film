import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  plan: 'normal' as 'normal' | 'premium' | 'ultra',
  context: vi.fn(),
  svg: vi.fn((..._args: unknown[]) => '<svg/>'),
  raster: vi.fn(),
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/firebase-admin', () => ({
  AdminAccessError: class extends Error {
    constructor(public status: number, message: string) { super(message) }
  },
}))
vi.mock('@/lib/server/profile', () => ({ getOwnShareCardContext: (...args: unknown[]) => state.context(...args) }))
vi.mock('@/lib/share-card-artwork', () => ({
  SHARE_CARD_ACCENTS: { violet: '#fff', fuchsia: '#fff' },
  SHARE_CARD_DIMENSIONS: { portrait: { width: 1080, height: 1350 }, story: { width: 1080, height: 1920 } },
  buildShareCardSvg: (...args: unknown[]) => state.svg(...args),
  shareCardFilename: () => 'card.png',
}))
vi.mock('sharp', () => ({ default: (...args: unknown[]) => { state.raster(...args); return { png: () => ({ toBuffer: async () => Buffer.from('png') }) } } }))
import { renderOwnShareCard } from '@/lib/server/share-card'

beforeEach(() => {
  state.plan = 'normal'; state.raster.mockClear(); state.svg.mockClear(); state.context.mockReset()
  state.context.mockImplementation(async () => ({ plan: state.plan, profile: { displayName: 'Owner' }, favoriteMovies: [] }))
})
describe('server share-card theme authorization', () => {
  it.each([
    ['normal', 'signature', true], ['normal', 'noir', false], ['normal', 'premiere', false],
    ['premium', 'signature', true], ['premium', 'noir', true], ['premium', 'premiere', false],
    ['ultra', 'signature', true], ['ultra', 'noir', true], ['ultra', 'premiere', true],
  ] as const)('%s / %s allowed=%s', async (plan, theme, allowed) => {
    state.plan = plan
    const result = renderOwnShareCard('authenticated-owner', { theme, plan: 'ultra', uid: 'someone-else', fields: [] })
    if (allowed) expect((await result).filename).toBe('card.png')
    else { await expect(result).rejects.toMatchObject({ status: 403 }); expect(state.raster).not.toHaveBeenCalled(); expect(state.svg).not.toHaveBeenCalled() }
    expect(state.context).toHaveBeenCalledWith('authenticated-owner', '30d')
  })
  it('defaults unknown/missing themes to free and never opts in private fields', async () => {
    await renderOwnShareCard('owner', { theme: '__proto__', plan: 'ultra' })
    expect(state.svg).toHaveBeenCalledWith(expect.objectContaining({ theme: 'signature', fields: [], selectedMovies: [] }))
  })
  it('rejects posters outside the owners favorites before rasterization', async () => {
    await expect(renderOwnShareCard('owner', { favoriteMovieSlugs: ['private-other-user-film'] })).rejects.toMatchObject({ status: 400 })
    expect(state.raster).not.toHaveBeenCalled()
  })
  it('rechecks entitlement for every render after downgrade', async () => {
    state.plan = 'ultra'
    await renderOwnShareCard('owner', { theme: 'premiere' })
    state.plan = 'normal'
    await expect(renderOwnShareCard('owner', { theme: 'premiere' })).rejects.toMatchObject({ status: 403 })
    expect(state.context).toHaveBeenCalledTimes(2)
  })
})
