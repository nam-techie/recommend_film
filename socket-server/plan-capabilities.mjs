// @ts-check
/** @typedef {import('../lib/plan-capability-types').AccountPlan} AccountPlan */
/** @typedef {import('../lib/plan-capability-types').PlanCapabilities} PlanCapabilities */
/** @typedef {import('../lib/plan-capability-types').RemoteCommand} RemoteCommand */

// One runtime module consumed directly by Next.js AND the Node socket service.
export const CINEMA_LIMITS = Object.freeze({ regular: 32, vip: 4, capacity: 36 })
/** @type {readonly AccountPlan[]} */
export const PLAN_IDS = Object.freeze(['normal', 'premium', 'ultra'])
/** @type {readonly RemoteCommand[]} */
const BASIC_REMOTE = ['play', 'pause', 'toggle', 'seek', 'seek_relative', 'resync', 'episode_previous', 'episode_next']
/** @type {readonly RemoteCommand[]} */
const FULL_REMOTE = [...BASIC_REMOTE, 'volume', 'mute', 'fullscreen']
const BASIC_REACTIONS = ['❤️', '😂', '🔥', '😮', '👏', '😢']
const PLUS_REACTIONS = [...BASIC_REACTIONS, '😍', '🤩']
const ULTRA_REACTIONS = [...PLUS_REACTIONS, '🎬', '🌟']
/** @type {Pick<PlanCapabilities, 'canJoinRoom' | 'social' | 'hosting' | 'simultaneousDevices'>} */
const common = {
  canJoinRoom: true,
  social: { core: true, tasteMatch: 'basic', movieNightHost: false, sharedWatchlist: false, groupVoting: false },
  hosting: { schedule: false, coHost: false, guestPasses: 0, moderation: 'none' },
  simultaneousDevices: null,
}
/** @template T @param {T} value @returns {T} */
function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze)
    Object.freeze(value)
  }
  return value
}
/** @type {Readonly<Record<AccountPlan, PlanCapabilities>>} */
export const PLAN_CAPABILITIES = freeze({
  normal: {
    personalization: { level: 'basic', profilePreferences: false, librarySignals: false, recentBehavior: false, diversify: false, movieDna: 'preview', smartLists: false, naturalLanguageDiscovery: 'basic' },
    ...common, moviesPerDay: 3, episodesPerMoviePerDay: 5,
    canCreateRoom: false, roomAccessModes: [], roomMaxMembers: 0,
    canChat: true, canReact: true, canUseVoice: false,
    appearance: { showcases: [], textEffects: [], tiltCard: false, lanyard: 'none', liquidGlass: false },
    cinema: { access: 'standard', vipCharacter: false, vipSeats: false, themes: ['default'] },
    identity: { badge: 'normal', shareCardThemes: ['signature'] },
    reactions: BASIC_REACTIONS,
    remote: { level: 'none', commands: [] }, affiliate: { everyEligibleSessions: 1 },
  },
  premium: {
    personalization: { level: 'personalized', profilePreferences: true, librarySignals: true, recentBehavior: false, diversify: false, movieDna: 'full', smartLists: true, naturalLanguageDiscovery: 'personalized' },
    ...common, moviesPerDay: null, episodesPerMoviePerDay: null,
    social: { ...common.social, tasteMatch: 'advanced', movieNightHost: true, sharedWatchlist: true, groupVoting: true },
    hosting: { ...common.hosting, moderation: 'basic' },
    canCreateRoom: true, roomAccessModes: ['link_only'], roomMaxMembers: 8,
    canChat: true, canReact: true, canUseVoice: false,
    appearance: { showcases: ['accordion', 'depth'], textEffects: ['masked', 'depth'], tiltCard: true, lanyard: 'standard', liquidGlass: false },
    cinema: { access: 'standard_plus', vipCharacter: false, vipSeats: false, themes: ['default', 'classic', 'midnight'] },
    identity: { badge: 'premium', shareCardThemes: ['signature', 'noir'] },
    reactions: PLUS_REACTIONS,
    remote: { level: 'basic', commands: BASIC_REMOTE }, affiliate: { everyEligibleSessions: 3 },
  },
  ultra: {
    personalization: { level: 'advanced', profilePreferences: true, librarySignals: true, recentBehavior: true, diversify: true, movieDna: 'advanced', smartLists: true, naturalLanguageDiscovery: 'advanced' },
    ...common, moviesPerDay: null, episodesPerMoviePerDay: null,
    social: { ...common.social, tasteMatch: 'advanced', movieNightHost: true, sharedWatchlist: true, groupVoting: true },
    hosting: { schedule: true, coHost: true, guestPasses: 2, moderation: 'advanced' },
    canCreateRoom: true, roomAccessModes: ['public', 'link_only', 'password'], roomMaxMembers: CINEMA_LIMITS.capacity,
    canChat: true, canReact: true, canUseVoice: true,
    appearance: { showcases: ['accordion', 'depth', 'morph', 'flex'], textEffects: ['masked', 'depth', 'fuzzy', 'rotating'], tiltCard: true, lanyard: 'premiere', liquidGlass: true },
    cinema: { access: 'premium', vipCharacter: true, vipSeats: true, themes: ['default', 'classic', 'midnight', 'neon', 'galaxy', 'retro'] },
    identity: { badge: 'ultra', shareCardThemes: ['signature', 'noir', 'premiere'] },
    reactions: ULTRA_REACTIONS,
    remote: { level: 'full', commands: FULL_REMOTE }, affiliate: { everyEligibleSessions: null },
  },
})
/** @param {unknown} plan @returns {AccountPlan} */
export function normalizePlan(plan) { return plan === 'premium' || plan === 'ultra' ? plan : 'normal' }
/** @param {unknown} plan @returns {PlanCapabilities} */
export function getPlanCapabilities(plan) { return PLAN_CAPABILITIES[normalizePlan(plan)] }
/** @param {unknown} plan @param {string} theme */
export function canUseShareCardTheme(plan, theme) {
  return getPlanCapabilities(plan).identity.shareCardThemes.some(value => value === theme)
}
/** @param {unknown} plan @param {string} command */
export function canUseRemoteCommand(plan, command) {
  return getPlanCapabilities(plan).remote.commands.some(value => value === command)
}
// Compatibility projection; never maintain a second business-rule table.
export const WATCH_PARTY_PLAN_CAPABILITIES = freeze(Object.fromEntries(PLAN_IDS.map(plan => {
  const c = getPlanCapabilities(plan)
  return [plan, { canCreateRoom: c.canCreateRoom, accessModes: c.roomAccessModes, maxMembers: c.roomMaxMembers, canChat: c.canChat, canReact: c.canReact, canVoice: c.canUseVoice }]
})))
