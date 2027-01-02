// Stand-ins for accounts, sockets and microphones, so capture-tour.cjs can show member screens with made-up people.
import React, { useState } from 'react'

const view = new URLSearchParams(location.search).get('v')
const user = { uid: 'me', displayName: 'Minh Anh', getIdToken: async () => 'sample' }
const entitlement = { uid: 'me', plan: 'ultra', status: 'active' }
export const auth = { currentUser: user }, database = null
export const useAuth = () => ({ user, loading: false, getIdToken: user.getIdToken })
export const useMonetization = () => ({ entitlement, entitlementLoading: false, trackEvent() {} })
export const useMonetizationSignal = () => () => {}
export const MonetizationLink = ({ context, locked, ...rest }) => <a {...rest} />
export const useRouter = () => ({ push() {}, replace() {} }), usePathname = () => '/', useSearchParams = () => new URLSearchParams()

export const Link = React.forwardRef(({ prefetch, ...rest }, ref) => <a ref={ref} {...rest} />)
export const Image = ({ fill, priority, unoptimized, loader, quality, ...rest }) => <img {...rest} style={fill ? { position: 'absolute', inset: 0, width: '100%', height: '100%' } : undefined} />
export const dynamic = load => { const Part = React.lazy(() => load().then(m => ({ default: m.default || m }))); return props => <React.Suspense fallback={null}><Part {...props} /></React.Suspense> }

const song = (videoId, title) => ({ videoId, title, favorite: true, url: 'https://www.youtube.com/watch?v=' + videoId, savedAt: 1 })
export const useKaraokeLibrary = () => useState(() => ({ library: { revision: 0, songs: { aaaaaaaaaaa: song('aaaaaaaaaaa', 'Chuyến xe cuối ngày') }, playlists: {} }, loading: false, loadError: '', reload() {}, mutate() {}, favorite() {}, exportSongs() {} }))[0]

const paired = view === 'remote-on'
export const useRemoteHandset = () => ({
  session: paired ? {} : null, phase: paired ? 'connected' : 'unpaired', pending: false, error: '', pair() {}, command() {}, reconnect() {}, forget() {},
  snapshot: paired ? { title: 'Gia Đình Quái Vật', roomName: 'Phim tối thứ bảy', episodeName: 'Tập 2', episodeId: 'e', plan: 'ultra', isPlaying: true, commands: ['play', 'pause', 'toggle', 'seek', 'seek_relative', 'resync', 'episode_previous', 'episode_next', 'volume', 'mute'], previousEpisode: 'Tập 1', nextEpisode: 'Tập 3' } : null,
  screen: paired ? { episodeId: 'e', currentTime: 1520, duration: 5580, isPlaying: true, muted: false, volume: 0.5, volumeWritable: true, playerState: 'playing' } : null,
})

const person = (memberId, displayName, host = false) => ({ memberId, displayName, host, connected: true, accountPlan: 'ultra' })
const queued = (id, label, addedBy) => ({ id, videoId: 'bbbbbbbbbbb', label, addedBy, requests: [], partners: [] })
const asking = view === 'karaoke-duet'
const room = {
  id: 'HATHO2026A', name: 'Hát cuối tuần', revision: 1, expiresAt: Date.now() + 9e6, micBlocked: {}, chatMuted: {}, banned: {},
  members: { me: person('me', 'Minh Anh', true), nam: person('nam', 'Hoàng Nam'), ha: person('ha', 'Thu Hà') },
  queue: [queued('q2', 'Mưa đầu mùa (bản song ca)', 'nam'), queued('q3', 'Thành phố lên đèn', 'ha')],
  performance: {
    performanceId: 'p', song: queued('q1', 'Chuyến xe cuối ngày', 'me'), singerMemberId: 'me', state: 'playing', control: 1, partners: [], requests: asking ? ['ha'] : [],
    mics: { me: { authorized: false, revocationPending: false } }, lastReportAt: Date.now(), playback: { currentTime: 74, isPlaying: true, serverUpdatedAt: Date.now() },
  },
}
export const io = () => {
  const handlers = {}, socket = {
    connected: true, on(event, run) { handlers[event] = run; return socket }, off() { return socket }, disconnect() {}, removeAllListeners() {}, timeout() { return socket },
    emit(event, _data, done) { done?.(null, { ok: true, serverTime: Date.now(), access: { plan: 'ultra' } }) },
  }
  setTimeout(() => { handlers.connect?.(); handlers['room:snapshot']?.(structuredClone(room)) }, 50)
  return socket
}
export const Track = { Source: {}, Kind: {} }, RoomEvent = {}
export class Room { remoteParticipants = new Map(); localParticipant = { getTrackPublication() {} }; on() { return this } async connect() {} async disconnect() {} }
window.YT = { Player: class {
  constructor(element, options) {
    element.innerHTML = '<div style="position:absolute;inset:0;display:grid;place-items:center;text-align:center;background:radial-gradient(circle at 50% 110%,#7b2a8c,#1b1030 55%,#090b11);color:#fff;font:700 clamp(18px,3.4vw,40px)/1.5 var(--font-display)">Video YouTube của bài hát<br>chiếu ở đây</div>'
    setTimeout(() => options.events.onReady(), 0)
  }
  cueVideoById() {} playVideo() {} pauseVideo() {} seekTo() {} setVolume() {} destroy() {}
  getCurrentTime() { return 74 } getDuration() { return 245 } getPlayerState() { return 1 }
} }
