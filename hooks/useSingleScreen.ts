'use client'

import { useCallback, useEffect, useState } from 'react'
import { onValue, ref, set } from 'firebase/database'
import { useAuth } from '@/components/auth/AuthProvider'
import { database } from '@/lib/firebase'

const DEVICE_KEY = 'cinemind:device'
let memoryId = ''
/** One id per browser, so two tabs count as the same device. */
function deviceId() {
  try {
    const saved = localStorage.getItem(DEVICE_KEY)
    if (saved) return saved
    memoryId ||= crypto.randomUUID()
    localStorage.setItem(DEVICE_KEY, memoryId)
  } catch { memoryId ||= crypto.randomUUID() }
  return memoryId
}

/**
 * One account plays on one device: the newest one wins and the others stop. A device that lost power never locks the account.
 * shortcut: the check runs in the browser, move it to the server if the film links themselves become private.
 */
export function useSingleScreen(playing: boolean) {
  const { user } = useAuth()
  const [elsewhere, setElsewhere] = useState(false)
  const uid = user?.uid

  const claim = useCallback(() => {
    setElsewhere(false)
    if (uid && database) void set(ref(database, `users/${uid}/nowPlaying`), { device: deviceId(), at: Date.now() }).catch(() => undefined)
  }, [uid])

  useEffect(() => {
    if (!playing || !uid || !database) return
    claim()
    // Our own write is seen first, so an older device's claim does not flash by.
    return onValue(ref(database, `users/${uid}/nowPlaying/device`), (snapshot) => setElsewhere(snapshot.exists() && snapshot.val() !== deviceId()), () => undefined)
  }, [claim, playing, uid])

  return { elsewhere, claim }
}
