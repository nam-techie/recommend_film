const KEY = 'cinemind:signed-in'

/** What this browser saw last time, so pages need not wait for Firebase to say it again. A hint only: it grants nothing. */
export function readAuthHint(): 'in' | 'out' | null {
  try { const value = localStorage.getItem(KEY); return value === 'in' || value === 'out' ? value : null } catch { return null }
}
export function writeAuthHint(signedIn: boolean) {
  try { localStorage.setItem(KEY, signedIn ? 'in' : 'out') } catch { /* Private mode: every visit waits as before. */ }
}
