import 'server-only'
import { getDatabase } from 'firebase-admin/database'
import { getFirebaseAdminApp } from './firebase-admin'
import { getUserEntitlement } from './monetization'
import { MonetizationError } from './monetization-error'
import type { AccountPlan } from '@/lib/plan-capability-types'

const LEASE_MS = 90_000
type Limits = Record<AccountPlan, number>
type DeviceLease = { admittedAt: number; tabs: Record<string, number>; closedTabs?: Record<string, number> }
type LeaseState = Record<string, DeviceLease>

export function configuredDeviceLimits(): Limits | null {
  const raw = process.env.CINEMIND_DEVICE_LIMITS
  if (!raw?.trim()) return null
  let value: unknown
  try { value = JSON.parse(raw) } catch { throw new MonetizationError('DEVICE_CONFIG', 'Cấu hình phiên thiết bị chưa hợp lệ.', 503) }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new MonetizationError('DEVICE_CONFIG', 'Cấu hình phiên thiết bị chưa hợp lệ.', 503)
  const limits = value as Limits
  if (Object.keys(limits).length !== 3 || !['normal', 'premium', 'ultra'].every(plan => Number.isSafeInteger(limits[plan as AccountPlan]) && limits[plan as AccountPlan] > 0)
    || limits.normal >= limits.premium || limits.premium >= limits.ultra) throw new MonetizationError('DEVICE_CONFIG', 'Cần cấu hình số thiết bị tăng dần theo ba gói.', 503)
  return limits
}

function leaseRef(uid: string) {
  if (!uid || /[.#$\[\]/]/.test(uid)) throw new MonetizationError('DEVICE_IDENTITY', 'Danh tính phiên không hợp lệ.', 400)
  return getDatabase(getFirebaseAdminApp()).ref(`monetization/deviceLeases/${uid}`)
}
function validId(value: string) { return /^[a-zA-Z0-9_-]{16,128}$/.test(value) && !['__proto__', 'constructor', 'prototype'].includes(value) }
function liveLeases(stored: LeaseState | null, now: number): LeaseState {
  const live: LeaseState = Object.create(null)
  for (const [id, row] of Object.entries(stored || {})) {
    if (!validId(id) || !row || !Number.isFinite(row.admittedAt)) continue
    const tabs = Object.fromEntries(Object.entries(row.tabs || {}).filter(([tab, expires]) => validId(tab) && Number.isFinite(expires) && expires > now && expires <= now + LEASE_MS))
    const closedTabs = Object.fromEntries(Object.entries(row.closedTabs || {}).filter(([tab, expires]) => validId(tab) && Number.isFinite(expires) && expires > now && expires <= now + LEASE_MS))
    for (const tab of Object.keys(closedTabs)) delete tabs[tab]
    if (Object.keys(tabs).length || Object.keys(closedTabs).length) live[id] = { admittedAt: row.admittedAt, tabs, closedTabs }
  }
  return live
}

// Internal boundary only: callers must authenticate UID and verify a server-issued
// browser identity and a server-issued tab admission timestamp before calling.
// Never pass an issuedAt supplied by a client without verifying its signed claim.
export async function acquireDeviceLease(uid: string, verifiedDeviceId: string, tabId: string, verifiedIssuedAt: number) {
  return updateDeviceLease(uid, verifiedDeviceId, tabId, verifiedIssuedAt)
}

// Renewal cannot create a lease. After expiry/release a new admission is required.
export async function renewDeviceLease(uid: string, verifiedDeviceId: string, tabId: string) {
  return updateDeviceLease(uid, verifiedDeviceId, tabId, null)
}

async function updateDeviceLease(uid: string, verifiedDeviceId: string, tabId: string, issuedAt: number | null) {
  const limits = configuredDeviceLimits()
  if (!limits) return { enabled: false as const, limit: null, expiresAt: null }
  if (!validId(verifiedDeviceId) || !validId(tabId)) throw new MonetizationError('DEVICE_IDENTITY', 'Danh tính phiên không hợp lệ.', 400)
  const limit = limits[(await getUserEntitlement(uid)).plan]
  let rejected = false
  let expiresAt = 0
  const result = await leaseRef(uid).transaction((stored: LeaseState | null) => {
    const now = Date.now()
    rejected = false
    const rows = liveLeases(stored, now)
    if (issuedAt !== null && (!Number.isFinite(issuedAt) || issuedAt > now || issuedAt <= now - LEASE_MS)) { rejected = true; return rows }
    // Deterministic downgrade: retain the earliest active browser admissions.
    const active = Object.entries(rows).filter(([, row]) => Object.keys(row.tabs).length)
      .sort((a, b) => a[1].admittedAt - b[1].admittedAt || a[0].localeCompare(b[0]))
    for (const [, row] of active.slice(limit)) {
      row.closedTabs ||= {}
      for (const tab of Object.keys(row.tabs)) row.closedTabs[tab] = now + LEASE_MS
      row.tabs = {}
    }
    const current = rows[verifiedDeviceId]
    const hasActiveDevice = current && Object.keys(current.tabs).length > 0
    if (current?.closedTabs?.[tabId] || (issuedAt === null && !current?.tabs[tabId])) { rejected = true; return rows }
    if (!hasActiveDevice && active.slice(0, limit).length >= limit) { rejected = true; return rows }
    // Technical bookkeeping bounds, not sold device quotas.
    if (!current && Object.keys(rows).length >= 128) { rejected = true; return rows }
    const device = current || { admittedAt: now, tabs: {}, closedTabs: {} }
    if (!device.tabs[tabId] && Object.keys(device.tabs).length + Object.keys(device.closedTabs || {}).length >= 64) { rejected = true; return rows }
    if (!hasActiveDevice) device.admittedAt = now
    expiresAt = now + LEASE_MS
    device.tabs[tabId] = expiresAt
    rows[verifiedDeviceId] = device
    return rows
  }, undefined, false)
  if (!result.committed || rejected) throw new MonetizationError('DEVICE_LIMIT', 'Phiên thiết bị đã hết hạn, đã đóng hoặc đạt giới hạn. Mở lại phiên sau khi đóng thiết bị khác.', 409)
  return { enabled: true as const, limit, expiresAt }
}

export async function releaseDeviceLease(uid: string, verifiedDeviceId: string, tabId: string, verifiedIssuedAt: number) {
  if (!configuredDeviceLimits()) return
  if (!validId(verifiedDeviceId) || !validId(tabId)) return
  await leaseRef(uid).transaction((stored: LeaseState | null) => {
    const now = Date.now()
    const rows = liveLeases(stored, now)
    const existing = rows[verifiedDeviceId]
    // A close that beats its start still leaves a short-lived tombstone.
    const freshAdmission = Number.isFinite(verifiedIssuedAt) && verifiedIssuedAt <= now && verifiedIssuedAt > now - LEASE_MS
    if (existing?.tabs[tabId] || existing?.closedTabs?.[tabId] || freshAdmission) {
      if (!existing && Object.keys(rows).length >= 128) return rows
      const device = existing || { admittedAt: now, tabs: {}, closedTabs: {} }
      device.closedTabs ||= {}
      if (!device.tabs[tabId] && !device.closedTabs[tabId] && Object.keys(device.tabs).length + Object.keys(device.closedTabs).length >= 64) return rows
      delete device.tabs[tabId]
      device.closedTabs[tabId] = now + LEASE_MS
      rows[verifiedDeviceId] = device
    }
    return Object.keys(rows).length ? rows : null
  }, undefined, false)
}
