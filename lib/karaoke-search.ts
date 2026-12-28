export interface KaraokeSong { videoId: string; title: string; channel: string }

/** One spelling per search, because every new one costs a call out of 100 a day. */
export function karaokeQuery(input: string) {
  const text = input.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 80)
  return text.length < 2 ? '' : /karaoke|beat|tone/.test(text) ? text : `${text} karaoke`
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }
/** YouTube sends titles escaped for HTML; React would show the codes. */
export const plainTitle = (title: string) => title.replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => ENTITIES[name])

export function parseSongs(data: unknown): KaraokeSong[] {
  const items = (data as { items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } }> })?.items
  return (Array.isArray(items) ? items : []).flatMap(({ id, snippet }) => id?.videoId && /^[\w-]{11}$/.test(id.videoId) && snippet?.title
    ? [{ videoId: id.videoId, title: plainTitle(snippet.title).trim().slice(0, 120), channel: plainTitle(snippet.channelTitle || '').slice(0, 80) }] : [])
}
