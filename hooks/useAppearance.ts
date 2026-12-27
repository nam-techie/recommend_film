'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { useAuth } from '@/components/auth/AuthProvider'
import { useEntitlement } from '@/hooks/useEntitlement'
import { DEFAULT_APPEARANCE, parsePreferences, type AppearancePreferences, type TitleStyle } from '@/lib/appearance'
import { getPlanCapabilities, normalizePlan } from '@/lib/plan-capabilities.mjs'
import type { AccountPlan } from '@/lib/plan-capability-types'

const KEY = 'cinemind:appearance'
const CHANGED = 'cinemind:appearance-changed'
const PREVIEW_KEY = 'cinemind:preview-plan'

let cache: { raw: string | null; value: AppearancePreferences } = { raw: null, value: DEFAULT_APPEARANCE }
function snapshot() {
  let raw: string | null = null
  try { raw = window.localStorage.getItem(KEY) } catch { /* storage blocked: keep defaults */ }
  if (raw !== cache.raw) cache = { raw, value: parsePreferences(raw) }
  return cache.value
}
function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange)
  window.addEventListener('storage', onChange)
  return () => { window.removeEventListener(CHANGED, onChange); window.removeEventListener('storage', onChange) }
}

/** Dev server only: `?previewPlan=ultra` lets the owner look at each tier. It changes looks, never access. */
function useDevPreviewPlan() {
  const [plan, setPlan] = useState<AccountPlan | null>(null)
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return
    const asked = new URLSearchParams(window.location.search).get('previewPlan')
    if (asked) window.sessionStorage.setItem(PREVIEW_KEY, asked)
    const stored = window.sessionStorage.getItem(PREVIEW_KEY)
    setPlan(stored && stored !== 'off' ? normalizePlan(stored) : null)
  }, [])
  return plan
}

export function useAppearance() {
  const { user, loading: authLoading } = useAuth()
  const { entitlement } = useEntitlement()
  const preview = useDevPreviewPlan()
  const prefs = useSyncExternalStore(subscribe, snapshot, () => DEFAULT_APPEARANCE)
  const plan: AccountPlan = preview || (user && entitlement?.uid === user.uid ? entitlement.plan : 'normal')
  const capabilities = getPlanCapabilities(plan)
  const allowed = capabilities.appearance
  const themes = capabilities.cinema.themes

  const update = useCallback((change: Partial<AppearancePreferences>) => {
    try { window.localStorage.setItem(KEY, JSON.stringify({ ...snapshot(), ...change })) } catch { /* not persisted */ }
    window.dispatchEvent(new Event(CHANGED))
  }, [])

  // A style saved while on a higher plan falls back once that plan ends.
  const titleStyle: TitleStyle = prefs.titleStyle !== 'default' && allowed.textEffects.includes(prefs.titleStyle) ? prefs.titleStyle : 'default'
  const theme = themes.includes(prefs.theme) ? prefs.theme : 'default'
  /** False until we know whose plan this is, so nothing is repainted for a moment on every load. */
  const known = Boolean(preview) || (!authLoading && (!user || entitlement?.uid === user.uid))
  return { plan, known, allowed, themes, prefs, titleStyle, theme, update }
}
