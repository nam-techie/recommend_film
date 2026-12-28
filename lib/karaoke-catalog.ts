import type { KaraokeSong } from './karaoke-search'

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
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
  return [...exact, ...loose].slice(0, limit)
}

let loading: Promise<CatalogSong[]> | undefined
/** Loaded once, when the singer first touches the search box. */
export function loadCatalog() {
  return loading ||= fetch('/api/karaoke/catalog').then((response) => response.ok ? response.json() : Promise.reject(Error('catalog'))).then(readCatalog).catch(() => { loading = undefined; return [] })
}
