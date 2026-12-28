'use client'

import { useRef, useState } from 'react'
import { Check, Loader2, Plus, Search } from 'lucide-react'
import { findSongs, loadCatalog, type CatalogSong } from '@/lib/karaoke-catalog'
import type { KaraokeSong } from '@/lib/karaoke-search'
import { karaokeYoutubeId } from '@/lib/karaoke-youtube-title'
import { StageButton } from './KaraokePrimitives'
import styles from './KaraokeStage.module.css'

const IDEAS = ['Nhạc trẻ', 'Song ca', 'Bolero', 'Remix', 'Nhạc xuân', 'Guitar']
const PEEK = 4, FULL = 10

/** One box for a song name or a YouTube link. Typing looks through the ready-made catalogue; YouTube itself is asked only when that is not enough. */
export function KaraokeSongSearch({ disabled, full, queued, search, add }: {
  disabled: boolean; full: boolean; queued: string[]
  search: (query: string) => Promise<KaraokeSong[]>; add: (url: string, title: string) => Promise<boolean>
}) {
  const [text, setText] = useState(''), [catalog, setCatalog] = useState<CatalogSong[]>([])
  const [asked, setAsked] = useState(''), [shown, setShown] = useState(FULL)
  /** Answers from YouTube itself, for the words in `asked`. */
  const [online, setOnline] = useState<KaraokeSong[] | null>(null), [searching, setSearching] = useState(false), [error, setError] = useState('')
  const latest = useRef(0)
  const value = text.trim(), isLink = !!karaokeYoutubeId(value), entered = !!asked && value === asked
  const load = async () => { const songs = await loadCatalog(); setCatalog(songs); return songs }

  const ask = async (query: string) => {
    const ticket = ++latest.current
    setSearching(true); setError('')
    try { const songs = await search(query); if (ticket === latest.current) setOnline(songs) }
    catch (e) { if (ticket === latest.current) setError((e as Error).message) }
    finally { if (ticket === latest.current) setSearching(false) }
  }
  const enter = async (query: string) => {
    latest.current++; setSearching(false)
    setText(query); setAsked(query); setShown(FULL); setOnline(null); setError('')
    if (!findSongs(await load(), query, 1).length) await ask(query)
  }
  const submit = async () => {
    if (isLink) { if (await add(value, '')) setText(''); return }
    if (/^https?:\/\//i.test(value)) { setError('Đây không phải link một video YouTube.'); return }
    if (value) await enter(value)
  }

  const local = isLink || full ? [] : findSongs(catalog, value)
  const found = entered ? [...(online || []), ...local.filter(song => !online?.some(other => other.videoId === song.videoId))] : local
  const visible = found.slice(0, entered ? shown : PEEK)
  return <div className={styles.songSearch}>
    <form role="search" className={styles.addSong} onSubmit={event => { event.preventDefault(); void submit() }}>
      <div>
        <input id="song-url" type="text" enterKeyHint="search" autoComplete="off" aria-label="Tìm bài hát hoặc dán link YouTube" placeholder="Tên bài, ca sĩ hoặc link YouTube" value={text} onFocus={() => void load()} onChange={event => { setText(event.target.value); setError('') }} maxLength={300} disabled={full} />
        <StageButton type="submit" disabled={full || searching || !value || (isLink && disabled)}>{searching ? <Loader2 size={16} className={styles.spinner} aria-hidden="true" /> : isLink ? <Plus size={16} aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}{isLink ? 'Thêm' : 'Tìm'}</StageButton>
      </div>
    </form>
    {full ? <p className={styles.fine}>Hàng chờ đã đủ 20 bài.</p> : !value && <div className={styles.songIdeas} aria-label="Gợi ý">{IDEAS.map(idea => <button key={idea} type="button" onClick={() => void enter(idea)}>{idea}</button>)}</div>}
    {error && <p role="alert" className={styles.fine}>{error}</p>}
    {visible.length > 0 && <>
      <ul className={styles.songResults} aria-label="Bài hát tìm được">{visible.map(song => {
        const added = queued.includes(song.videoId)
        return <li key={song.videoId}><button type="button" disabled={disabled || added} aria-label={added ? `${song.title}, đã có trong hàng chờ` : `Thêm ${song.title}`} onClick={() => void add(`https://www.youtube.com/watch?v=${song.videoId}`, song.title)}>
          <img src={`https://i.ytimg.com/vi/${song.videoId}/mqdefault.jpg`} alt="" width={96} height={54} loading="lazy" />
          <span><strong>{song.title}</strong><small>{song.channel} · YouTube</small></span>
          {added ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
        </button></li>
      })}</ul>
      {found.length > visible.length && <StageButton quiet onClick={() => entered ? setShown(count => count + FULL) : void enter(value)}>{entered ? 'Xem thêm' : 'Xem tất cả'}</StageButton>}
    </>}
    {!isLink && value.length > 1 && !full && (entered
      ? online ? !found.length && <p role="status" className={styles.fine}>Không thấy bài nào. Thử thêm tên ca sĩ.</p>
        : !searching && <StageButton onClick={() => void ask(value)}><Search size={16} aria-hidden="true" />Tìm thêm trên YouTube</StageButton>
      : !found.length && <p className={styles.fine}>Bấm Enter để tìm trên YouTube.</p>)}
  </div>
}
