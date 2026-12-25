'use client'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Download, Heart, ListPlus, Pencil, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react'
import { ConfirmButton, StageButton } from './KaraokePrimitives'
import type { KaraokeLibrary, KaraokeSavedSong } from '@/lib/karaoke-library'
import { fetchKaraokeYoutubeTitle } from '@/lib/karaoke-youtube-title'
import styles from './KaraokeStage.module.css'

const PAGE = 50
type Props = { library: KaraokeLibrary; loading: boolean; playlistMode: boolean; remaining: number; canQueue: boolean; busy: boolean; mutate: (body: object) => Promise<void>; reload: () => Promise<void>; exportSongs: (ids: string[]) => Promise<void>; enqueue: (songs: { url: string; label: string }[]) => Promise<void>; run: (job: () => Promise<unknown>) => Promise<void> }
export function KaraokeLibraryPanel({ library, loading, playlistMode, remaining, canQueue, busy, mutate, reload, exportSongs, enqueue, run }: Props) {
  const [playlistId, setPlaylistId] = useState(''), [search, setSearch] = useState(''), [selected, setSelected] = useState<string[]>([]), [page, setPage] = useState(0)
  const [form, setForm] = useState<'create' | 'rename' | null>(null), [editing, setEditing] = useState('')
  const [notice, setNotice] = useState<{ text: string; undo?: () => void } | null>(null)
  const menu = useRef<HTMLDetailsElement>(null), known = useRef<string[]>([])

  const playlists = Object.values(library.playlists), playlist = playlistMode ? library.playlists[playlistId] || playlists[0] : undefined
  const all = (playlistMode ? (playlist?.videoIds || []).map(id => library.songs[id]) : Object.values(library.songs).filter(song => song.favorite).sort((a, b) => b.savedAt - a.savedAt || a.videoId.localeCompare(b.videoId))).filter(Boolean)
  const songs = all.filter(song => song.title.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi')))
  const chosen = songs.filter(song => selected.includes(song.videoId)), pages = Math.max(1, Math.ceil(songs.length / PAGE)), at = Math.min(page, pages - 1)

  useEffect(() => { setPage(0); setSelected([]) }, [search, playlist?.id, playlistMode])
  useEffect(() => { setForm(null); setEditing(''); setNotice(null) }, [playlist?.id, playlistMode])
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(null), notice.undo ? 10000 : 5000); return () => clearTimeout(timer) }, [notice])
  // Open a playlist as soon as it has been created.
  useEffect(() => {
    const ids = Object.keys(library.playlists), fresh = ids.find(id => !known.current.includes(id))
    if (fresh && known.current.length) setPlaylistId(fresh)
    known.current = ids
  }, [library.playlists])

  const act = (job: () => Promise<unknown>, text: string, undo?: () => void) => void run(async () => { setNotice(null); await job(); setNotice({ text, undo }) })
  const queue = (list: KaraokeSavedSong[]) => act(async () => { await enqueue(list.map(song => ({ url: song.url, label: song.title }))); setSelected([]) }, `Đã thêm ${list.length} bài vào hàng chờ.`)
  const save = (song: KaraokeSavedSong, change: Partial<KaraokeSavedSong>) => mutate({ action: 'song', url: song.url, title: song.title, favorite: song.favorite, ...change })
  const favorite = (song: KaraokeSavedSong) => act(() => save(song, { favorite: !song.favorite }), song.favorite ? `Đã bỏ tim “${song.title}”.` : `Đã thêm “${song.title}” vào Yêu thích.`, song.favorite ? () => act(() => save(song, { favorite: true }), 'Đã khôi phục.') : undefined)
  const setSongs = (id: string, videoIds: string[]) => mutate({ action: 'playlist:songs', id, videoIds })
  const drop = (list: KaraokeSavedSong[]) => {
    if (!playlist) return
    const before = playlist.videoIds, gone = list.map(song => song.videoId)
    act(async () => { await setSongs(playlist.id, before.filter(id => !gone.includes(id))); setSelected([]) }, `Đã bỏ ${list.length} bài khỏi playlist.`)
  }
  const submitPlaylist = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name') || '').trim()
    act(async () => { await mutate(form === 'rename' ? { action: 'playlist:rename', id: playlist!.id, name } : { action: 'playlist:create', name }); setForm(null) }, form === 'rename' ? 'Đã đổi tên playlist.' : `Đã tạo “${name}”.`)
  }

  return <section className={styles.library}>
    <div className={styles.libraryHeader}>
      <div><h1>{playlistMode ? 'Playlist của tôi' : 'Yêu thích'}</h1><p className={styles.fine}>Chỉ mình bạn thấy · đã lưu {Object.keys(library.songs).length}/500 bài</p></div>
      <div className={styles.row}>
        <StageButton disabled={busy || !all.length} onClick={() => void run(() => exportSongs(all.map(song => song.videoId)))}><Download size={16} aria-hidden="true" />Xuất Word</StageButton>
        <StageButton quiet className={styles.iconAction} aria-label="Tải lại thư viện" title="Tải lại" disabled={busy || loading} onClick={() => void run(reload)}><RefreshCw size={16} aria-hidden="true" /></StageButton>
      </div>
    </div>

    {playlistMode && <>
      <div className={styles.chips} role="group" aria-label="Chọn playlist">
        {playlists.map(item => <StageButton key={item.id} aria-pressed={item.id === playlist?.id} onClick={() => setPlaylistId(item.id)}>{item.name}<small>{item.videoIds.length}</small></StageButton>)}
        <StageButton quiet disabled={busy} aria-expanded={form === 'create'} onClick={() => setForm(form === 'create' ? null : 'create')}><Plus size={16} aria-hidden="true" />Playlist mới</StageButton>
      </div>
      {form && <form key={form} className={styles.inlineForm} onSubmit={submitPlaylist}>
        <input name="name" aria-label="Tên playlist" placeholder="Tên playlist" defaultValue={form === 'rename' ? playlist?.name : ''} maxLength={80} required pattern=".*\S.*" autoFocus />
        <StageButton primary type="submit" disabled={busy}>{form === 'rename' ? 'Lưu tên' : 'Tạo'}</StageButton><StageButton quiet onClick={() => setForm(null)}>Hủy</StageButton>
      </form>}
    </>}

    {notice && <p role="status" className={styles.notice}>{notice.text}{notice.undo && <StageButton quiet disabled={busy} onClick={notice.undo}>Hoàn tác</StageButton>}</p>}

    {(all.length > 0 || playlist) && <div className={styles.listTools}>
      {songs.length > 0 && <label className={styles.pickAll}><input type="checkbox" checked={chosen.length === songs.length} onChange={event => setSelected(event.target.checked ? songs.map(song => song.videoId) : [])} />Chọn tất cả</label>}
      {all.length > 0 && <label className={styles.search}><Search size={16} aria-hidden="true" /><input type="search" aria-label="Tìm tên bài" placeholder="Tìm tên bài…" value={search} onChange={event => setSearch(event.target.value)} /></label>}
      {playlist && <div className={styles.row}>
        <StageButton quiet disabled={busy} onClick={() => setForm(form === 'rename' ? null : 'rename')}><Pencil size={16} aria-hidden="true" />Đổi tên</StageButton>
        <ConfirmButton quiet disabled={busy} confirm="Bấm lần nữa để xóa" onConfirm={() => act(() => mutate({ action: 'playlist:delete', id: playlist.id }), `Đã xóa “${playlist.name}”.`)}><Trash2 size={16} aria-hidden="true" />Xóa playlist</ConfirmButton>
      </div>}
    </div>}

    {loading ? <p role="status" className={styles.empty}>Đang tải thư viện…</p>
      : !songs.length ? <div className={styles.emptyList}><Heart size={28} strokeWidth={1.5} aria-hidden="true" /><p>{search && all.length ? 'Không có bài nào khớp tên bạn tìm.' : !playlistMode ? 'Chưa có bài yêu thích. Bấm tim ở bài đang hát hoặc trong hàng chờ để lưu lại.' : playlist ? 'Playlist này chưa có bài. Vào Yêu thích, chọn bài rồi bấm Thêm vào playlist.' : 'Chưa có playlist nào. Bấm Playlist mới để tạo.'}</p></div>
      : <ol className={styles.songList}>{songs.slice(at * PAGE, at * PAGE + PAGE).map(song => <li key={song.videoId} data-selected={selected.includes(song.videoId)}>
        {editing === song.videoId
          ? <form className={styles.inlineForm} onSubmit={event => { event.preventDefault(); const title = String(new FormData(event.currentTarget).get('title') || '').trim(); act(async () => { await save(song, { title }); setEditing('') }, 'Đã đổi tên bài.') }}>
            <input name="title" aria-label="Tên bài" defaultValue={song.title} maxLength={120} required pattern=".*\S.*" autoFocus />
            <StageButton primary type="submit" disabled={busy}>Lưu tên</StageButton>
            <StageButton disabled={busy} onClick={() => act(async () => { const title = await fetchKaraokeYoutubeTitle(song.videoId); if (!title) throw Error('Chưa lấy được tên từ YouTube. Hãy tự đặt tên bài.'); await save(song, { title }); setEditing('') }, 'Đã lấy lại tên từ YouTube.')}>Lấy tên từ YouTube</StageButton>
            <StageButton quiet onClick={() => setEditing('')}>Hủy</StageButton>
          </form>
          : <>
            <label className={styles.songPick}><input type="checkbox" aria-label={`Chọn ${song.title}`} checked={selected.includes(song.videoId)} onChange={event => setSelected(old => event.target.checked ? [...old, song.videoId] : old.filter(id => id !== song.videoId))} />
              {/* eslint-disable-next-line @next/next/no-img-element -- small YouTube thumbnail, already sized */}
              <img src={`https://i.ytimg.com/vi/${song.videoId}/mqdefault.jpg`} alt="" width={96} height={54} loading="lazy" /><strong>{song.title}</strong></label>
            <div className={styles.songActions}>
              {canQueue && <StageButton disabled={busy || remaining < 1} title={remaining < 1 ? 'Hàng chờ đã đủ 20 bài' : undefined} aria-label={`Thêm ${song.title} vào hàng chờ`} onClick={() => queue([song])}><Plus size={16} aria-hidden="true" />Hàng chờ</StageButton>}
              <StageButton quiet className={styles.iconAction} disabled={busy} title={song.favorite ? 'Bỏ yêu thích' : 'Yêu thích'} aria-label={`Yêu thích ${song.title}`} aria-pressed={song.favorite} onClick={() => favorite(song)}><Heart size={16} fill={song.favorite ? 'currentColor' : 'none'} aria-hidden="true" /></StageButton>
              <StageButton quiet className={styles.iconAction} disabled={busy} title="Đổi tên" aria-label={`Đổi tên ${song.title}`} onClick={() => setEditing(song.videoId)}><Pencil size={16} aria-hidden="true" /></StageButton>
              {playlist && <StageButton quiet className={styles.iconAction} disabled={busy} title="Bỏ khỏi playlist" aria-label={`Bỏ ${song.title} khỏi playlist`} onClick={() => drop([song])}><X size={16} aria-hidden="true" /></StageButton>}
            </div>
          </>}
      </li>)}</ol>}

    {pages > 1 && <div className={styles.pager}><StageButton disabled={!at} onClick={() => setPage(at - 1)}>Trang trước</StageButton><span>{at + 1}/{pages}</span><StageButton disabled={at + 1 >= pages} onClick={() => setPage(at + 1)}>Trang sau</StageButton></div>}
    {!canQueue && all.length > 0 && <p className={styles.fine}>Vào một phòng hát để thêm bài vào hàng chờ.</p>}

    {chosen.length > 0 && <div className={styles.selectionBar} role="region" aria-label="Bài đã chọn">
      <strong>Đã chọn {chosen.length}</strong>
      {canQueue && <StageButton primary disabled={busy || chosen.length > remaining} onClick={() => queue(chosen)}><Plus size={16} aria-hidden="true" />Thêm vào hàng chờ</StageButton>}
      <details ref={menu} className={styles.menu} onKeyDown={event => { if (event.key === 'Escape') menu.current!.open = false }}><summary><ListPlus size={16} aria-hidden="true" />Thêm vào playlist</summary><div>
        {playlists.filter(item => item.id !== playlist?.id).map(item => <StageButton key={item.id} quiet disabled={busy} onClick={() => { menu.current!.open = false; act(async () => { await setSongs(item.id, [...new Set([...item.videoIds, ...chosen.map(song => song.videoId)])]); setSelected([]) }, `Đã thêm ${chosen.length} bài vào “${item.name}”.`) }}>{item.name}</StageButton>)}
        {!playlists.some(item => item.id !== playlist?.id) && <p className={styles.fine}>{playlistMode ? 'Chưa có playlist nào khác.' : 'Chưa có playlist. Tạo ở tab Playlist của tôi.'}</p>}
      </div></details>
      {playlist && <StageButton disabled={busy} onClick={() => drop(chosen)}><X size={16} aria-hidden="true" />Bỏ khỏi playlist</StageButton>}
      <StageButton disabled={busy} onClick={() => void run(() => exportSongs(chosen.map(song => song.videoId)))}><Download size={16} aria-hidden="true" />Xuất Word</StageButton>
      <StageButton quiet onClick={() => setSelected([])}>Bỏ chọn</StageButton>
      {canQueue && chosen.length > remaining && <p role="status" className={styles.fine}>Hàng chờ chỉ còn {remaining} chỗ, hãy bớt bài chọn.</p>}
    </div>}
  </section>
}
