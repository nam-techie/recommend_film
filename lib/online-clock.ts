const KEY = 'cinemind:online-today'

const dayOf = (now: number) => { const date = new Date(now); return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}` }

/** Seconds spent here today, on this device. A new day starts from zero. */
export function readOnline(now = Date.now()): number {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) || 'null')
    return saved?.day === dayOf(now) && Number.isFinite(saved.seconds) && saved.seconds >= 0 ? saved.seconds : 0
  } catch { return 0 }
}

/** Reads before it writes, so tabs looked at one after another add up. */
// shortcut: two windows side by side both count, share one ticking tab if that ever matters
export function addOnline(seconds: number, now = Date.now()): number {
  const total = readOnline(now) + seconds
  try { window.localStorage.setItem(KEY, JSON.stringify({ day: dayOf(now), seconds: total })) } catch { /* not remembered */ }
  return total
}
