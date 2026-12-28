'use client'

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '@/components/auth/AuthProvider'
import {
  PLAN_CAPABILITIES,
  PLAN_DEFINITIONS,
  type AccountEntitlement,
  type AccountPlan,
  type PlanCapabilities,
  type PlanCatalogEntry,
} from '@/lib/monetization'

const FALLBACK_PLANS = Object.fromEntries((['normal', 'premium', 'ultra'] as AccountPlan[]).map((id) => [id, {
  ...PLAN_DEFINITIONS[id],
  versionId: 'builtin-v1',
  effectiveAt: 0,
  saleEnabled: id === 'normal',
  source: 'fallback_unavailable' as const,
}])) as Record<AccountPlan, PlanCatalogEntry>

const REMEMBERED = 'cinemind:entitlement'
/** The plan this browser saw last, shown while the server is asked again. It changes looks only: every paid action is checked on the server. */
function rememberedEntitlement(uid: string): AccountEntitlement | null {
  try {
    const saved = JSON.parse(localStorage.getItem(REMEMBERED) || 'null') as AccountEntitlement | null
    return saved?.uid === uid && saved.plan in PLAN_CAPABILITIES && (!saved.expiresAt || saved.expiresAt > Date.now()) ? saved : null
  } catch { return null }
}
function rememberEntitlement(value: AccountEntitlement | null) {
  try { if (value) localStorage.setItem(REMEMBERED, JSON.stringify(value)); else localStorage.removeItem(REMEMBERED) } catch { /* Private mode: ask every time. */ }
}

export interface MonetizationContextValue {
  plans: Record<AccountPlan, PlanCatalogEntry>
  entitlement: AccountEntitlement | null
  capabilities: PlanCapabilities | null
  catalogLoading: boolean
  entitlementLoading: boolean
  catalogError: string | null
  entitlementError: string | null
  refreshCatalog: () => Promise<void>
  refreshEntitlement: () => Promise<void>
}

const MonetizationContext = createContext<MonetizationContextValue | null>(null)

export function MonetizationProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth()
  const [plans, setPlans] = useState(FALLBACK_PLANS)
  const [entitlement, setEntitlement] = useState<AccountEntitlement | null>(null)
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [entitlementLoading, setEntitlementLoading] = useState(true)
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [entitlementError, setEntitlementError] = useState<string | null>(null)

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true)
    try {
      const response = await fetch('/api/plans', { cache: 'no-store' })
      const payload = await response.json().catch(() => ({})) as { plans?: PlanCatalogEntry[]; error?: string }
      if (!response.ok || !payload.plans) throw new Error(payload.error || 'Bảng giá tạm thời không khả dụng.')
      setPlans(Object.fromEntries(payload.plans.map((plan) => [plan.id, plan])) as Record<AccountPlan, PlanCatalogEntry>)
      setCatalogError(payload.plans.some((plan) => plan.source === 'fallback_unavailable') ? 'Đang hiển thị giá dự phòng. Plus và Ultra tạm thời không bán cho tới khi kết nối lại bảng giá.' : null)
    } catch (error) {
      setPlans(FALLBACK_PLANS)
      setCatalogError(error instanceof Error ? error.message : 'Bảng giá tạm thời không khả dụng.')
    } finally {
      setCatalogLoading(false)
    }
  }, [])

  const refreshEntitlement = useCallback(async () => {
    if (!user) {
      rememberEntitlement(null)
      setEntitlement(null)
      setEntitlementError(null)
      setEntitlementLoading(false)
      return
    }
    const known = rememberedEntitlement(user.uid)
    setEntitlement((current) => current?.uid === user.uid ? current : known)
    setEntitlementLoading(!known)
    try {
      const token = await user.getIdToken()
      const response = await fetch('/api/me/entitlement', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      const payload = await response.json().catch(() => ({})) as { entitlement?: AccountEntitlement; error?: string }
      if (!response.ok || !payload.entitlement) throw new Error(payload.error || 'Không thể tải thông tin gói.')
      rememberEntitlement(payload.entitlement)
      setEntitlement(payload.entitlement)
      setEntitlementError(null)
    } catch (error) {
      setEntitlementError(error instanceof Error ? error.message : 'Không thể tải thông tin gói.')
    } finally {
      setEntitlementLoading(false)
    }
  }, [user])

  useEffect(() => { void refreshCatalog() }, [refreshCatalog])
  useEffect(() => {
    if (!authLoading) void refreshEntitlement()
  }, [authLoading, refreshEntitlement])

  const refreshedAt = useRef(0)
  useEffect(() => {
    const refreshVisible = () => {
      // Coming back to the tab fires both focus and visibilitychange, often many times a minute.
      if (document.visibilityState !== 'visible' || Date.now() - refreshedAt.current < 60_000) return
      refreshedAt.current = Date.now()
      void refreshCatalog()
      if (!authLoading) void refreshEntitlement()
    }
    const onVisibility = () => { if (document.visibilityState === 'visible') refreshVisible() }
    window.addEventListener('focus', refreshVisible)
    document.addEventListener('visibilitychange', onVisibility)
    const interval = window.setInterval(refreshVisible, 5 * 60_000)
    return () => {
      window.removeEventListener('focus', refreshVisible)
      document.removeEventListener('visibilitychange', onVisibility)
      window.clearInterval(interval)
    }
  }, [authLoading, refreshCatalog, refreshEntitlement])

  const value = useMemo<MonetizationContextValue>(() => ({
    plans,
    entitlement,
    capabilities: entitlement && PLAN_CAPABILITIES[entitlement.plan],
    catalogLoading,
    entitlementLoading: authLoading || entitlementLoading,
    catalogError,
    entitlementError,
    refreshCatalog,
    refreshEntitlement,
  }), [authLoading, catalogError, catalogLoading, entitlement, entitlementError, entitlementLoading, plans, refreshCatalog, refreshEntitlement])

  return <MonetizationContext.Provider value={value}>{children}</MonetizationContext.Provider>
}

export function useMonetization() {
  const value = useContext(MonetizationContext)
  if (!value) throw new Error('useMonetization must be used inside MonetizationProvider')
  return value
}
