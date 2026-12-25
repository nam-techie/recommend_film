export type CoHostScope = 'playback' | 'moderation'
export type GovernanceAction = 'cohost' | 'kick' | 'ban' | 'unban' | 'mute' | 'unmute' | 'revoke_mic' | 'restore_mic' | 'guest' | 'revoke_guest'
export type GovernanceSnapshot = {
  roomId: string; revision: number; checkedAt: number; owner: boolean; ownerPlan: 'normal' | 'premium' | 'ultra'
  canControlPlayback: boolean; canModerate: boolean; ownMuted: boolean; ownMicRevoked: boolean; ownGuestExpiresAt: number | null
  remainingPasses?: number; bans?: { memberId: string; displayName: string }[]
  audit?: { action: GovernanceAction; actorMemberId: string; targetMemberId: string; at: number }[]
  members: Record<string, { coHostScopes: CoHostScope[]; guestExpiresAt: number | null; muted?: boolean; micRevoked?: boolean }>
}
export type GovernanceInput = { action: GovernanceAction; memberId: string; scopes?: CoHostScope[] }
export type GovernanceResult = { ok: boolean; code?: string; snapshot?: GovernanceSnapshot; enforcementPending?: boolean }
export type ChangeGovernance = (input: GovernanceInput) => Promise<GovernanceResult>
