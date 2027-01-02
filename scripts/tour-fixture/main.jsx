import React from 'react'
import { createRoot } from 'react-dom/client'
import { fetchMovieDetail, fetchMoviesByFilter } from '@/lib/api'
import { parseDiscoveryPrompt, rankDiscoveryCandidates } from '@/lib/discovery'

const view = new URLSearchParams(location.search).get('v')
const prompt = 'Phim hài dưới 100 phút, không kinh dị'

// The same rules the server runs, on real films.
async function discover() {
  const intent = parseDiscoveryPrompt(prompt)
  const list = await fetchMoviesByFilter({ type_list: 'phim-le', category: 'hai-huoc', limit: 24, page: 1 })
  const details = (await Promise.all(list.data.items.map(item => fetchMovieDetail(item.slug).catch(() => null)))).map(detail => detail?.movie).filter(Boolean)
  const picks = rankDiscoveryCandidates(details, intent, { genreAffinity: {}, favorites: [], completed: new Set(), dismissed: new Set(), recent: {}, personalized: false, advanced: false })
  return { version: 'discovery-rules-v1', level: 'basic', intent, picks, state: 'ready', personalized: false, scanned: details.length, unavailable: 0, notes: [] }
}
const films = [['gia-dinh-quai-vat-1', 'Gia Đình Quái Vật 1', 2017], ['tad-and-the-magic-lamp', 'Tad and the Magic Lamp', 2025], ['earwig-va-phu-thuy', 'Earwig Và Phù Thủy', 2020]].map(([slug, title, year]) => ({ slug, title, year }))
const night = {
  id: 'n', ownerUid: 'me', ownerName: 'Minh Anh', name: 'Tối phim thứ bảy', kind: 'night', phase: view === 'night-done' ? 'selected' : 'voting', revision: 1, round: 1, updatedAt: 0, status: 'joined',
  isOwner: true, locked: false, memberLimit: 8, members: [['me', 'Minh Anh'], ['a', 'Hoàng Nam'], ['b', 'Thu Hà'], ['c', 'Đức Huy']].map(([uid, name]) => ({ uid, name })), invited: [], candidates: films,
  ownVotes: { [films[0].slug]: true }, scores: [[3, 0, 3], [2, 1, 3], [1, 1, 2]].map(([yes, no, answered], i) => ({ slug: films[i].slug, yes, no, answered })), winner: view === 'night-done' ? films[0].slug : null, totalVoters: 3, canSchedule: true, schedule: null,
}
const share = (names, values) => names.map((name, i) => ({ name, percent: values[i] }))
function viewing() {
  const base = { titles: 34, episodes: 61, sessions: 74, minutes: 3120 }, days = {}
  for (let i = 0; i < 175; i++) if ((i * 7 + i % 5) % 3) days[new Date(Date.now() - i * 864e5).toISOString().slice(0, 10)] = 20 + (i * 37) % 130
  const full = { ...base, completionPercent: 72, returnSessions: 3, genres: share(['Hành động', 'Hài hước', 'Hoạt hình', 'Tâm lý', 'Viễn tưởng'], [31, 24, 19, 15, 11]), timeBands: share(['Sáng', 'Chiều', 'Tối', 'Đêm'], [6, 17, 59, 18]), weeks: [], months: [] }
  return { level: 'advanced', state: 'ready', computedAt: 0, basic: base, days, full: { ...full, weeks: [180, 240, 90, 310, 260, 150, 340, 280, 210, 390, 300, 370].map((minutes, i) => ({ label: `${i + 1}`, minutes, sessions: 4 })) }, recap: {} }
}
const realFetch = window.fetch
window.fetch = async (url, options) => {
  const path = String(url)
  if (!path.startsWith('/api/')) return realFetch(url, options && { signal: options.signal })
  const body = path.includes('discovery') ? await discover() : path.includes('movie-nights/') ? { night } : path.includes('movie-nights') ? { items: [{ ...night }], canHost: true, memberLimit: 8, recentOnly: false, unavailable: 0 }
    : path.includes('viewing-analytics') ? viewing() : path.includes('share-card/context') ? {
      profile: { displayName: 'Minh Anh', username: 'minhanh', createdAt: 17e11, favoriteGenres: ['Hài hước', 'Hoạt hình', 'Phiêu lưu'] }, plan: 'ultra', range: '30d', analytics: { available: false, collectedFrom: null, qualifiedViews: 0, watchHours: 0, completionRate: 0 },
      activity: { moviesOpened: 34, episodesWatched: 61, watchHours: 52, source: 'legacy_resume' }, favoriteMovies: [], mediaUploadEnabled: false } : {}
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
}

const screens = {
  karaoke: () => import('@/components/karaoke/KaraokePilotPage').then(m => <m.default roomId="HATHO2026A" />),
  discovery: () => import('@/components/discovery/NaturalLanguageDiscovery').then(m => <m.NaturalLanguageDiscovery />),
  night: () => import('@/components/movie-nights/MovieNightPage').then(m => <m.MovieNightPage ownerUid="me" id="n" />),
  nights: () => import('@/components/movie-nights/MovieNightHub').then(m => <m.MovieNightHub />),
  remote: () => import('@/components/remote/RemoteControlPage').then(m => <m.default />),
  stats: () => import('@/components/account/ViewingStats').then(m => <div className="page-shell py-8"><h1 className="text-title-1 mb-6 text-fg">Gu phim của bạn</h1><m.ViewingStats /></div>),
  share: () => import('@/components/account/ShareCardBuilder').then(m => <div className="page-shell py-8"><m.ShareCardBuilder /></div>),
}
screens[view.split('-')[0]]().then(element => createRoot(document.getElementById('root')).render(element))
