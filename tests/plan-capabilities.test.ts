import { describe, expect, it } from 'vitest'
import { PLAN_CAPABILITIES as legacy, resolveEntitlement } from '@/lib/monetization'
import { PLAN_CAPABILITIES, PLAN_IDS, WATCH_PARTY_PLAN_CAPABILITIES, getPlanCapabilities, canUseShareCardTheme, canUseRemoteCommand } from '@/lib/plan-capabilities.mjs'
import { CAPABILITY_OVERVIEW, getPlanHighlights } from '@/lib/plan-presentation'

describe('single capability runtime', () => {
  it('keeps the compatibility export identical and projects socket permissions from it', () => {
    expect(legacy).toBe(PLAN_CAPABILITIES)
    for (const id of PLAN_IDS) {
      const c = getPlanCapabilities(id), socket = WATCH_PARTY_PLAN_CAPABILITIES[id]
      expect(socket).toEqual({ canCreateRoom: c.canCreateRoom, accessModes: c.roomAccessModes, maxMembers: c.roomMaxMembers, canChat: c.canChat, canReact: c.canReact, canVoice: c.canUseVoice })
      expect(Object.isFrozen(c.identity.shareCardThemes)).toBe(true)
    }
  })
  it('falls back to free for unknown plans and expired entitlements', () => {
    expect(getPlanCapabilities('admin')).toBe(PLAN_CAPABILITIES.normal)
    expect(getPlanCapabilities({ plan: 'ultra' })).toBe(PLAN_CAPABILITIES.normal)
    expect(getPlanCapabilities(resolveEntitlement('u', { plan: 'ultra', expiresAt: 10 }, 11).plan).canUseVoice).toBe(false)
  })
  it('preserves free participation without granting paid hosting, VIP or microphone', () => {
    expect(PLAN_CAPABILITIES.normal).toMatchObject({ canJoinRoom: true, canChat: true, canReact: true, canCreateRoom: false, canUseVoice: false, cinema: { vipSeats: false, vipCharacter: false }, social: { core: true } })
    expect(PLAN_CAPABILITIES.premium.roomAccessModes).toEqual(['link_only'])
    expect(PLAN_CAPABILITIES.premium.roomMaxMembers).toBe(8)
    expect(PLAN_CAPABILITIES.ultra.roomMaxMembers).toBe(36)
  })
  it('makes basic share cards free and enforces premium theme / remote boundaries', () => {
    for (const id of PLAN_IDS) expect(canUseShareCardTheme(id, 'signature')).toBe(true)
    expect(canUseShareCardTheme('normal', 'noir')).toBe(false)
    expect(canUseShareCardTheme('premium', 'noir')).toBe(true)
    expect(canUseShareCardTheme('premium', 'premiere')).toBe(false)
    expect(canUseShareCardTheme('ultra', 'premiere')).toBe(true)
    expect(canUseShareCardTheme('ultra', '__proto__')).toBe(false)
    expect(canUseRemoteCommand('normal', 'play')).toBe(false)
    expect(canUseRemoteCommand('premium', 'seek')).toBe(true)
    expect(canUseRemoteCommand('premium', 'volume')).toBe(false)
    expect(canUseRemoteCommand('ultra', 'volume')).toBe(true)
    expect(canUseRemoteCommand('ultra', 'ban')).toBe(false)
  })
  it('enables only the shipped recommendation signals for each tier', () => {
    expect(PLAN_CAPABILITIES.normal.personalization).toMatchObject({ level: 'basic', profilePreferences: false, librarySignals: false, recentBehavior: false, diversify: false })
    expect(PLAN_CAPABILITIES.premium.personalization).toMatchObject({ level: 'personalized', profilePreferences: true, librarySignals: true, recentBehavior: false, diversify: false })
    expect(PLAN_CAPABILITIES.ultra.personalization).toMatchObject({ level: 'advanced', profilePreferences: true, librarySignals: true, recentBehavior: true, diversify: true })
  })
  it('keeps roadmap disabled and exposes all 40 read-only admin rows', () => {
    expect(CAPABILITY_OVERVIEW).toHaveLength(40)
    expect(new Set(CAPABILITY_OVERVIEW.map(row => row.name)).size).toBe(40)
    for (const id of PLAN_IDS) {
      const c = getPlanCapabilities(id)
      expect(c.hosting).toEqual({ schedule: id === 'ultra', coHost: id === 'ultra', guestPasses: id === 'ultra' ? 2 : 0, moderation: id === 'ultra' ? 'advanced' : id === 'premium' ? 'basic' : 'none' })
      expect(c.personalization.movieDna).toBe(({ normal: 'preview', premium: 'full', ultra: 'advanced' })[id])
      expect(c.personalization.smartLists).toBe(id !== 'normal')
      expect(c.personalization.naturalLanguageDiscovery).toBe(({ normal: 'basic', premium: 'personalized', ultra: 'advanced' })[id])
      expect(c.social.movieNightHost).toBe(id !== 'normal')
      expect(c.social.sharedWatchlist).toBe(id !== 'normal')
      expect(c.social.groupVoting).toBe(id !== 'normal')
      expect(c.simultaneousDevices).toBeNull()
      expect(getPlanHighlights(id).join(' ')).toContain('Movie DNA')
      expect(getPlanHighlights(id).join(' ')).not.toMatch(/co-host|Guest Pass|Remote/)
    }
  })
})
