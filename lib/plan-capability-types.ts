import type { CinemaThemeId } from './cinema-theme-types'
export type AccountPlan = 'normal' | 'premium' | 'ultra'
export type RoomAccessMode = 'public' | 'link_only' | 'password'
export type RemoteCommand = 'play' | 'pause' | 'toggle' | 'seek' | 'seek_relative' | 'volume' | 'mute' | 'fullscreen' | 'resync' | 'episode_previous' | 'episode_next'
export type ShowcaseId = 'accordion' | 'depth' | 'morph' | 'flex'
export type TextEffectId = 'masked' | 'depth' | 'fuzzy' | 'rotating'
export interface PlanCapabilities {
  // Looks only, gated in the browser: nothing here protects data.
  readonly appearance: { readonly showcases: readonly ShowcaseId[]; readonly textEffects: readonly TextEffectId[]; readonly tiltCard: boolean; readonly lanyard: 'none' | 'standard' | 'premiere'; readonly liquidGlass: boolean }
  readonly moviesPerDay: number | null
  readonly episodesPerMoviePerDay: number | null
  readonly canJoinRoom: boolean
  readonly canCreateRoom: boolean
  readonly roomAccessModes: readonly RoomAccessMode[]
  readonly roomMaxMembers: number
  readonly canChat: boolean
  readonly canReact: boolean
  readonly reactions: readonly string[]
  readonly canUseVoice: boolean
  readonly cinema: { readonly access: 'standard' | 'standard_plus' | 'premium'; readonly vipCharacter: boolean; readonly vipSeats: boolean; readonly themes: readonly CinemaThemeId[] }
  readonly identity: { readonly badge: AccountPlan; readonly shareCardThemes: readonly ('signature' | 'noir' | 'premiere')[] }
  readonly remote: { readonly level: 'none' | 'basic' | 'full'; readonly commands: readonly RemoteCommand[] }
  readonly affiliate: { readonly everyEligibleSessions: number | null }
  // Free keeps its existing ranking. Paid signals are enforced by the server;
  // separate intelligence products remain off until their implementations ship.
  readonly personalization: { readonly level: 'basic' | 'personalized' | 'advanced'; readonly profilePreferences: boolean; readonly librarySignals: boolean; readonly recentBehavior: boolean; readonly diversify: boolean; readonly movieDna: 'preview' | 'full' | 'advanced'; readonly smartLists: boolean; readonly naturalLanguageDiscovery: 'basic' | 'personalized' | 'advanced' }
  readonly social: { readonly core: true; readonly tasteMatch: 'basic' | 'advanced'; readonly movieNightHost: boolean; readonly sharedWatchlist: boolean; readonly groupVoting: boolean }
  readonly hosting: { readonly schedule: boolean; readonly coHost: boolean; readonly guestPasses: number; readonly moderation: 'none' | 'basic' | 'advanced' }
  readonly simultaneousDevices: null
}
