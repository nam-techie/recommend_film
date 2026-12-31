type LockableOrientation = ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> }

/** Real full screen, turned sideways on phones. Throws where the browser has none for elements (iPhone), so callers can fall back. */
export async function enterFullscreen(element: HTMLElement) {
  await element.requestFullscreen({ navigationUI: 'hide' })
  const video = element.querySelector('video')
  if (video && video.videoHeight > video.videoWidth) return
  // Leaving full screen releases the lock. Desktops and iPads refuse it, which is fine.
  try { await (screen.orientation as LockableOrientation).lock?.('landscape') } catch { /* stays as held */ }
}

/** iPhone only: the system player, the one thing there that covers the browser bars. */
export function enterNativeVideoFullscreen(element: HTMLElement) {
  const video = element.querySelector('video') as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
  if (!video?.webkitEnterFullscreen) return false
  try { video.webkitEnterFullscreen(); return true } catch { return false }
}
