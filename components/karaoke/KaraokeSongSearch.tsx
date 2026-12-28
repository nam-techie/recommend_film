'use client'

import { useRef, useState } from 'react'
import { Check, Loader2, Plus, Search } from 'lucide-react'
import type { KaraokeSong } from '@/lib/karaoke-search'
import { karaokeYoutubeId } from '@/lib/karaoke-youtube-title'
import { StageButton } from './KaraokePrimitives'
import styles from './KaraokeStage.module.css'

const IDEAS = ['Nhạc trẻ', 'Bolero', 'Song ca', 'Nhạc Trịnh', 'Rap Việt', 'Nhạc thiếu nhi']

/** One box for both ways in: a song name to search, or a YouTube link to add at once. */
export function KaraokeSongSearch({ disabled, full, queued, search, add }: {
  disabled: boolean; full: boolean; queued: string[]
  search: (query: string) => Promise<KaraokeSong[]>; add: (url: string, title: string) => Promise<boolean>
}) {
  const [text, setText] = useState(''), [songs, setSongs] = useState<KaraokeSong[] | null>(null)
  const [searching, setSearching] = useState(false), [error, setError] = useState('')
  const latest = useRef(0)
  const isLink = !!karaokeYoutubeId(text.trim())
  const find = async (query: string) => {
    const ticket = ++latest.current
    setSearching(true); setError('')
    try { const found = await search(query); if (ticket === latest.current) setSongs(found) }
    catch (e) { if (ticket === latest.current) { setSongs(null); setError((e as Error).message) } }
    finally { if (ticket === latest.current) setSearching(false) }
  }
  const submit = async () => {
    const value = text.trim()
    if (isLink) { if (await add(value, '')) setText(''); return }
    if (/^https?:\/\//i.test(value)) { setError('Đây không phải link một video YouTube.'); return }
    if (value) await find(value)
  }
  return <div className={styles.songSearch}>
    <form role="search" className={styles.addSong} onSubmit={event => { event.preventDefault(); void submit() }}>
      <div>
        <input id="song-url" type="text" enterKeyHint="search" autoComplete="off" aria-label="Tìm bài hát hoặc dán link YouTube" placeholder="Tên bài, ca sĩ hoặc link YouTube" value={text} onChange={event => setText(event.target.value)} maxLength={300} disabled={full} />
        <StageButton type="submit" disabled={full || searching || !text.trim() || (isLink && disabled)}>{searching ? <Loader2 size={16} className={styles.spinner} aria-hidden="true" /> : isLink ? <Plus size={16} aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}{isLink ? 'Thêm' : 'Tìm'}</StageButton>
      </div>
    </form>
    {full ? <p className={styles.fine}>Hàng chờ đã đủ 20 bài.</p> : <div className={styles.songIdeas} aria-label="Gợi ý">{IDEAS.map(idea => <button key={idea} type="button" disabled={searching} onClick={() => { setText(idea); void find(idea) }}>{idea}</button>)}</div>}
    {error && <p role="alert" className={styles.fine}>{error}</p>}
    {songs && !full && <>
      <div className={styles.songFound}><p role="status">{songs.length ? `${songs.length} bài từ YouTube` : 'Không thấy bài nào. Thử thêm tên ca sĩ.'}</p><button type="button" onClick={() => setSongs(null)}>Ẩn kết quả</button></div>
      <ul className={styles.songResults}>{songs.map(song => {
        const added = queued.includes(song.videoId)
        return <li key={song.videoId}><button type="button" disabled={disabled || added} aria-label={added ? `${song.title}, đã có trong hàng chờ` : `Thêm ${song.title}`} onClick={() => void add(`https://www.youtube.com/watch?v=${song.videoId}`, song.title)}>
          <img src={`https://i.ytimg.com/vi/${song.videoId}/mqdefault.jpg`} alt="" width={96} height={54} loading="lazy" />
          <span><strong>{song.title}</strong><small>{song.channel}</small></span>
          {added ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
        </button></li>
      })}</ul>
    </>}
  </div>
}
