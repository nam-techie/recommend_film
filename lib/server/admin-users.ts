import 'server-only'

import { getAuth, type DecodedIdToken, type UserRecord } from 'firebase-admin/auth'
import { getDatabase } from 'firebase-admin/database'
import type { AdminUserSummary, EntitlementAdminAction } from '@/lib/admin-users'
import { parseAdminUidAllowlist } from '@/lib/admin-access'
import { addBillingCycle, resolveEntitlement, type AccountEntitlement } from '@/lib/monetization'
import { createPendingAudit, finishAudit, validateAuditReason } from '@/lib/server/audit'
import { queueUserOperationalDelivery } from '@/lib/server/operational-delivery'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'
import { MonetizationError } from '@/lib/server/monetization-error'

type PublicProfileAdmin = { username?: string; displayName?: string; avatar?: string }

function authService() { return getAuth(getFirebaseAdminApp()) }
function database() { return getDatabase(getFirebaseAdminApp()) }

function parseDate(value?: string) {
  if (!value) return null
  const result = Date.parse(value)
  return Number.isFinite(result) ? result : null
}

function protectedAdmin(user: UserRecord) {
  return user.customClaims?.admin === true || parseAdminUidAllowlist(process.env.ADMIN_FIREBASE_UIDS).includes(user.uid)
}

function serializeUser(user: UserRecord, profile: PublicProfileAdmin | null, storedEntitlement: AccountEntitlement | null): AdminUserSummary {
  return {
    uid: user.uid,
    email: user.email || null,
    displayName: profile?.displayName || user.displayName || null,
    photoURL: profile?.avatar || user.photoURL || null,
    providers: user.providerData.map((provider) => provider.providerId),
    emailVerified: user.emailVerified,
    disabled: user.disabled,
    createdAt: parseDate(user.metadata.creationTime),
    lastSignInAt: parseDate(user.metadata.lastSignInTime),
    ...(profile?.username ? { username: profile.username } : {}),
    entitlement: resolveEntitlement(user.uid, storedEntitlement),
    protectedAdmin: protectedAdmin(user),
  }
}

async function joinUsers(users: UserRecord[]) {
  const root = database()
  const [profilesSnapshot, entitlementsSnapshot] = await Promise.all([
    root.ref('publicProfiles').get(),
    root.ref('monetization/entitlements').get(),
  ])
  const profiles = (profilesSnapshot.val() || {}) as Record<string, PublicProfileAdmin>
  const entitlements = (entitlementsSnapshot.val() || {}) as Record<string, AccountEntitlement>
  return users.map((user) => serializeUser(user, profiles[user.uid] || null, entitlements[user.uid] || null))
}

export async function listAdminUsers(limitValue = 50, cursor?: string) {
  const limit = Math.max(1, Math.min(100, Number(limitValue) || 50))
  const result = await authService().listUsers(limit, cursor || undefined)
  return { users: await joinUsers(result.users), nextCursor: result.pageToken || null }
}

/** Any part of a name, username or email. */
export async function searchAdminUsers(queryValue: string) {
  const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()
  const query = plain(queryValue.trim().replace(/^@/, ''))
  if (!query || query.length > 320) throw new MonetizationError('INVALID_QUERY', 'Hãy nhập tên hoặc email.')
  const found: UserRecord[] = []
  const profiles = ((await database().ref('publicProfiles').get()).val() || {}) as Record<string, PublicProfileAdmin>
  let page: string | undefined
  do {
    const result = await authService().listUsers(1000, page)
    found.push(...result.users.filter((user) => [user.uid, user.email, user.displayName, profiles[user.uid]?.displayName, profiles[user.uid]?.username].some((value) => value && plain(value).includes(query))))
    page = result.pageToken
  } while (page && found.length < 50)
  return joinUsers(found.slice(0, 50))
}

export async function getAdminUserDetail(uid: string) {
  const [user, profile, entitlement] = await Promise.all([
    authService().getUser(uid).catch(error => {
      if (String((error as { code?: unknown })?.code || '').includes('user-not-found')) throw new MonetizationError('USER_NOT_FOUND', 'Không tìm thấy tài khoản.', 404)
      throw error
    }),
    database().ref(`publicProfiles/${uid}`).get(),
    database().ref(`monetization/entitlements/${uid}`).get(),
  ])
  return { user: serializeUser(user, profile.val(), entitlement.val()) }
}

async function disconnectWatchPartyUser(uid: string) {
  const base = (process.env.WATCH_PARTY_INTERNAL_URL || '').replace(/\/$/, '')
  const secret = process.env.WATCH_PARTY_INTERNAL_ADMIN_SECRET
  if (!base || !secret) return 'not_configured' as const
  try {
    const response = await fetch(`${base}/internal/admin/users/${encodeURIComponent(uid)}/disconnect`, {
      method: 'POST', headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(2500), cache: 'no-store',
    })
    return response.ok ? 'disconnected' as const : 'unavailable' as const
  } catch {
    return 'unavailable' as const
  }
}

export async function setAdminUserDisabled(targetUid: string, disabled: boolean, reasonValue: string, actor: DecodedIdToken) {
  const reason = validateAuditReason(reasonValue)
  const target = await authService().getUser(targetUid)
  if (target.uid === actor.uid && disabled) throw new MonetizationError('SELF_DISABLE_DENIED', 'Bạn không thể tự khóa tài khoản quản trị.', 409)
  if (protectedAdmin(target) && disabled) throw new MonetizationError('ADMIN_PROTECTED', 'Không thể khóa tài khoản quản trị từ màn người dùng.', 409)
  const audit = await createPendingAudit({ action: disabled ? 'user_disabled' : 'user_enabled', actorUid: actor.uid, targetUid, reason, before: { disabled: target.disabled } })
  try {
    const updated = await authService().updateUser(targetUid, { disabled })
    if (disabled) await authService().revokeRefreshTokens(targetUid)
    const disconnectStatus = disabled ? await disconnectWatchPartyUser(targetUid) : 'not_required'
    await finishAudit(audit.id, 'succeeded', { after: { disabled: updated.disabled, disconnectStatus } })
    await queueUserOperationalDelivery({
      eventId: audit.id,
      uid: targetUid,
      notification: {
        type: disabled ? 'account_disabled' : 'account_enabled',
        title: disabled ? 'Tài khoản đã bị khóa' : 'Tài khoản đã được mở khóa',
        body: disabled ? `Quyền đăng nhập đã bị khóa. Lý do: ${reason}` : `Bạn có thể đăng nhập lại CineMind. Lý do: ${reason}`,
        href: '/account?tab=security',
        severity: disabled ? 'warning' : 'success',
      },
      email: { kind: disabled ? 'account_disabled' : 'account_enabled', payload: { reason } },
    }).catch(() => undefined)
    return { user: (await joinUsers([updated]))[0], disconnectStatus }
  } catch (error) {
    await finishAudit(audit.id, 'failed', { errorCode: String((error as { code?: unknown })?.code || 'UNKNOWN') }).catch(() => undefined)
    throw error
  }
}

export async function revokeAdminUserSessions(targetUid: string, reasonValue: string, actor: Pick<DecodedIdToken, 'uid'>) {
  const reason = validateAuditReason(reasonValue)
  await authService().getUser(targetUid)
  const audit = await createPendingAudit({ action: 'user_sessions_revoked', actorUid: actor.uid, targetUid, reason })
  try {
    await authService().revokeRefreshTokens(targetUid)
    const disconnectStatus = await disconnectWatchPartyUser(targetUid)
    await finishAudit(audit.id, 'succeeded', { after: { disconnectStatus } })
    await queueUserOperationalDelivery({
      eventId: audit.id,
      uid: targetUid,
      notification: { type: 'sessions_revoked', title: 'Các phiên đăng nhập đã bị thu hồi', body: `Bạn cần đăng nhập lại trên các thiết bị. Lý do: ${reason}`, href: '/account?tab=security', severity: 'warning' },
      email: { kind: 'sessions_revoked', payload: { reason } },
    }).catch(() => undefined)
    return { ok: true, disconnectStatus }
  } catch (error) {
    await finishAudit(audit.id, 'failed', { errorCode: String((error as { code?: unknown })?.code || 'UNKNOWN') }).catch(() => undefined)
    throw error
  }
}

export async function mutateAdminEntitlement(targetUid: string, input: EntitlementAdminAction, actor: DecodedIdToken) {
  const reason = validateAuditReason(input.reason)
  await authService().getUser(targetUid)
  const entitlementRef = database().ref(`monetization/entitlements/${targetUid}`)
  const initialSnapshot = await entitlementRef.get()
  const initial = resolveEntitlement(targetUid, initialSnapshot.exists() ? initialSnapshot.val() as AccountEntitlement : null)
  const actionName = input.action === 'cancel' ? 'entitlement_cancelled' : input.action === 'extend' ? 'entitlement_extended' : input.action === 'replace' ? 'entitlement_replaced' : 'entitlement_granted'
  const audit = await createPendingAudit({ action: actionName, actorUid: actor.uid, targetUid, reason, before: initial })
  let failure: MonetizationError | null = null
  const now = Date.now()
  const result = await entitlementRef.transaction((stored: AccountEntitlement | null) => {
    const current = resolveEntitlement(targetUid, stored, now)
    // Cold cache: extending must not abort before the server value arrives.
    if (!stored && input.action === 'extend') return stored
    if (input.action === 'cancel') {
      return { uid: targetUid, plan: 'normal', billingCycle: null, status: 'active', startsAt: null, expiresAt: null, autoRenew: false, source: 'admin_gift', sourceId: audit.id, updatedAt: now } satisfies AccountEntitlement
    }
    if (input.action === 'extend') {
      if (current.plan === 'normal') { failure = new MonetizationError('PAID_PLAN_REQUIRED', 'Tài khoản chưa có gói trả phí để gia hạn.', 409); return }
      return { ...current, expiresAt: addBillingCycle(Math.max(now, current.expiresAt || now), input.billingCycle), billingCycle: input.billingCycle, source: 'admin_gift', sourceId: audit.id, updatedAt: now }
    }
    return {
      uid: targetUid, plan: input.plan, billingCycle: input.billingCycle, status: 'active', startsAt: now,
      expiresAt: addBillingCycle(now, input.billingCycle), autoRenew: false, source: 'admin_gift', sourceId: audit.id, updatedAt: now,
    } satisfies AccountEntitlement
  }, undefined, false)
  if (!result.committed) {
    const transactionFailure = failure as MonetizationError | null
    await finishAudit(audit.id, 'failed', { errorCode: transactionFailure?.code || 'ENTITLEMENT_UPDATE_FAILED' }).catch(() => undefined)
    throw transactionFailure || new MonetizationError('ENTITLEMENT_UPDATE_FAILED', 'Không thể cập nhật gói tài khoản.')
  }
  if (input.action === 'extend' && !result.snapshot.exists()) {
    await finishAudit(audit.id, 'failed', { errorCode: 'PAID_PLAN_REQUIRED' }).catch(() => undefined)
    throw new MonetizationError('PAID_PLAN_REQUIRED', 'Tài khoản chưa có gói trả phí để gia hạn.', 409)
  }
  const entitlement = resolveEntitlement(targetUid, result.snapshot.val() as AccountEntitlement)
  await finishAudit(audit.id, 'succeeded', { after: entitlement })
  const planName = entitlement.plan === 'ultra' ? 'CinePass Ultra' : entitlement.plan === 'premium' ? 'CinePass Plus' : 'CinePass'
  await queueUserOperationalDelivery({
    eventId: audit.id,
    uid: targetUid,
    notification: {
      type: 'entitlement_changed',
      title: input.action === 'cancel' ? 'Gói trả phí đã được hủy' : 'Gói tài khoản đã được cập nhật',
      body: `${planName}${entitlement.expiresAt ? ` có hiệu lực đến ${new Intl.DateTimeFormat('vi-VN').format(entitlement.expiresAt)}` : ''}. Lý do: ${reason}`,
      href: '/account',
      severity: input.action === 'cancel' ? 'warning' : 'success',
      ...(entitlement.plan !== 'normal' ? { plan: entitlement.plan } : {}),
    },
    email: { kind: 'entitlement_changed', payload: { reason, plan: entitlement.plan, planName, expiresAt: entitlement.expiresAt || null, action: input.action } },
  }).catch(() => undefined)
  return entitlement
}
