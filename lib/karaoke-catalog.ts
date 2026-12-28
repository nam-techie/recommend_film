import type { KaraokeSong } from './karaoke-search'

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** The same word with one letter missing, extra, wrong or swapped with its neighbour. */
function almost(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false
  let i = 1
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
}
export type CatalogSong = KaraokeSong & { key: string }

/** The file is [channel names, [videoId, channel number, title][]], small enough to send thousands of songs at once. */
export type CatalogFile = { channels: string[]; songs: Array<[string, number, string]> }
export const readCatalog = (file: CatalogFile): CatalogSong[] => file.songs.map(([videoId, channel, title]) => ({ videoId, title, channel: file.channels[channel] || '', key: ` ${fold(title)}` }))

/** Every typed word starts a word of the title, tone marks optional. Titles holding the exact phrase come first. */
export function findSongs(songs: CatalogSong[], typed: string, limit = 40): CatalogSong[] {
  const phrase = fold(typed), words = phrase.split(' ').filter(Boolean)
  if (phrase.length < 2) return []
  const exact: CatalogSong[] = [], loose: CatalogSong[] = []
  for (const song of songs) {
    if (song.key.includes(` ${phrase}`)) { if (exact.push(song) >= limit) break }
    else if (loose.length < limit && words.every((word) => song.key.includes(` ${word}`))) loose.push(song)
  }
  if (exact.length || loose.length) return [...exact, ...loose].slice(0, limit)
  // Nothing: allow one misspelled word.
  const close: CatalogSong[] = []
  for (const song of songs) {
    const wrong = words.filter((word) => !song.key.includes(` ${word}`))
    if (wrong.length === 1 && song.key.split(' ').some((word) => almost(word, wrong[0])) && close.push(song) >= limit) break
  }
  return close
}

/** Hands a picked song to the shared list when it is not there yet, and makes it findable here at once. Never holds up the queue. */
export async function contributeSong(videoId: string, token: () => Promise<string | null>) {
  const songs = await loadCatalog()
  if (songs.some((song) => song.videoId === videoId)) return
  const response = await fetch('/api/karaoke/catalog/add', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` }, body: JSON.stringify({ videoId }) }).catch(() => null)
  const { song } = response?.ok ? await response.json() as { song: KaraokeSong | null } : { song: null }
  if (song) songs.unshift(...readCatalog({ channels: [song.channel], songs: [[song.videoId, 0, song.title]] }))
}

let loading: Promise<CatalogSong[]> | undefined
/** Loaded once, when the singer first touches the search box. */
export function loadCatalog() {
  return loading ||= fetch('/api/karaoke/catalog').then((response) => response.ok ? response.json() : Promise.reject(Error('catalog'))).then(readCatalog).catch(() => { loading = undefined; return [] })
}
