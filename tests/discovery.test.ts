import { describe, expect, it } from 'vitest'
import { parseDiscoveryPrompt, rankDiscoveryCandidates } from '@/lib/discovery'
import type { Movie } from '@/lib/api'
const taste = () => ({ genreAffinity: {}, favorites: [], completed: new Set<string>(), dismissed: new Set<string>(), recent: {}, personalized: false, advanced: false })
const movie = (slug: string, extra: Partial<Movie> = {}): Movie => ({
  _id: slug, slug, name: slug, origin_name: slug, type: 'single', poster_url: '', thumb_url: '', is_copyright: false,
  sub_docquyen: false, chieurap: false, time: '90 phút', episode_current: 'Full', quality: 'HD', lang: 'Vietsub',
  year: 2026, category: [{ id: '1', slug: 'vien-tuong', name: 'Viễn tưởng' }], country: [], ...extra,
})
describe('explainable discovery parsing and ranking', () => {
  it('understands punctuation, negative genres and compound hours', () => {
    const intent = parseDiscoveryPrompt('Viễn tưởng, dưới 1 giờ 30 phút, không kinh dị!')
    expect(intent.genres).toEqual(['vien-tuong'])
    expect(intent.excludedGenres).toEqual(['kinh-di'])
    expect(intent.runtime).toEqual({ min: 1, max: 89 })
    expect(intent.type).toBe('single')
  })
  it('parses numeric ranges and keeps context safety limitations explicit', () => {
    const intent = parseDiscoveryPrompt('Phim 90–120 phút, xem cùng gia đình')
    expect(intent.runtime).toEqual({ min: 90, max: 120 })
    expect(intent.context).toBe('family')
    expect(intent.notes.join(' ')).toContain('không xác nhận phim phù hợp độ tuổi')
    expect(parseDiscoveryPrompt('Phim bộ 45 phút').notes.join(' ')).toContain('theo tập chưa được hỗ trợ')
  })
  it('does not relax unknown runtime or excluded genre requirements', () => {
    const intent = parseDiscoveryPrompt('Dưới 100 phút, không kinh dị')
    const candidates = [movie('valid'), movie('long', { time: '120 phút' }), movie('unknown', { time: 'Đang cập nhật' }),
      movie('series', { type: 'series' }), movie('horror', { category: [{ id: '2', slug: 'kinh-di', name: 'Kinh dị' }] }), movie('uncategorized', { category: [] })]
    expect(rankDiscoveryCandidates(candidates, intent, taste()).map(pick => pick.movie.slug)).toEqual(['valid'])
  })
  it('uses private completion/dismissal only when personalized', () => {
    const intent = parseDiscoveryPrompt('Viễn tưởng')
    const input = { ...taste(), completed: new Set(['film']) }
    expect(rankDiscoveryCandidates([movie('film')], intent, input)).toHaveLength(1)
    expect(rankDiscoveryCandidates([movie('film')], intent, { ...input, personalized: true })).toEqual([])
    expect(rankDiscoveryCandidates([movie('film')], { ...intent, allowWatched: true }, { ...input, personalized: true })).toHaveLength(1)
  })
  it('does not call a genre a proven plot twist and emits no duplicate lanes', () => {
    const result = rankDiscoveryCandidates([movie('film'), movie('film')], parseDiscoveryPrompt('Viễn tưởng, plot twist'), taste())
    expect(result).toHaveLength(1)
    expect(result[0].missing).toContain('Chưa xác minh: Bất ngờ / plot twist')
    expect(result[0].reasons.join(' ')).not.toContain('Mô tả có tín hiệu')
  })
})
