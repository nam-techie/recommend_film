import type { AccountPlan } from './plan-capability-types'
export type CinemaThemeId = 'default' | 'classic' | 'midnight' | 'neon' | 'galaxy' | 'retro'
export type CinemaThemePalette = {
  background: string; platform: string; carpet: string; dark: string
  wall: string; felt: string; feltDark: string; wood: string; trim: string; metal: string; curtain: string; fabric: string
  warm: string; warmEmission: string; cool: string; coolEmission: string
  carpetBase: string; carpetThread: string; carpetAccent: string
  sky: string; ground: string; keyLight: string; screenLight: string
}
export type CinemaThemeDefinition = { id: CinemaThemeId; name: string; description: string; palette: Readonly<CinemaThemePalette> }
export type CinemaThemeSnapshot = {
  roomId: string; themeId: CinemaThemeId; selectedThemeId: CinemaThemeId; revision: number; checkedAt: number
  ownerPlan: AccountPlan; availableThemes: CinemaThemeId[]
}
export type CinemaThemeResult = { ok: boolean; code?: string; snapshot?: CinemaThemeSnapshot }
export type ChangeCinemaTheme = (themeId: CinemaThemeId, revision: number) => Promise<CinemaThemeResult>
