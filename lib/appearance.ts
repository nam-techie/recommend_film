import type { CinemaThemeId } from './cinema-theme-types'
import type { TextEffectId } from './plan-capability-types'

export type TitleStyle = 'default' | TextEffectId
export interface AppearancePreferences {
  effects: boolean
  lanyard: boolean
  titleStyle: TitleStyle
  /** Colours of the whole site. */
  theme: CinemaThemeId
}

export const DEFAULT_APPEARANCE: AppearancePreferences = { effects: true, lanyard: true, titleStyle: 'default', theme: 'default' }

export const TITLE_STYLES: ReadonlyArray<{ id: TitleStyle; label: string; hint: string }> = [
  { id: 'default', label: 'Mặc định', hint: 'Chữ đậm, rõ' },
  { id: 'masked', label: 'Ảnh trong chữ', hint: 'Ảnh phim nằm trong lòng chữ' },
  { id: 'depth', label: 'Chữ nổi', hint: 'Dày như khối gỗ, nghiêng theo chuột' },
  { id: 'fuzzy', label: 'Chữ nhiễu', hint: 'Rung như băng video cũ' },
  { id: 'rotating', label: 'Chữ lật', hint: 'Lật qua lại giữa hai tên phim' },
]

/** The colours canvas effects need as plain hex. The real palettes live in app/globals.css. */
export const SITE_THEMES: Record<CinemaThemeId, { bg: string; accent: string; strong: string }> = {
  default: { bg: '#090b11', accent: '#d948ef', strong: '#a62ce2' },
  classic: { bg: '#100b09', accent: '#dca347', strong: '#9d5925' },
  midnight: { bg: '#070d17', accent: '#52a3fa', strong: '#1f5ce0' },
  neon: { bg: '#0f0916', accent: '#16dfc1', strong: '#823eda' },
  galaxy: { bg: '#0a0a1a', accent: '#9a89fa', strong: '#5741d2' },
  retro: { bg: '#100e09', accent: '#a9c44f', strong: '#536e2b' },
}

/** Remembered so app/layout.tsx can paint the right colours before React starts. */
export const PAINTED_THEME_KEY = 'cinemind:site-theme'

export function paintTheme(theme: CinemaThemeId) {
  if (theme === 'default') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
}

// Stored values come from the browser, so check every field instead of trusting the shape.
export function parsePreferences(raw: string | null): AppearancePreferences {
  try {
    const value = JSON.parse(raw || '{}') as Partial<AppearancePreferences>
    return {
      effects: typeof value.effects === 'boolean' ? value.effects : DEFAULT_APPEARANCE.effects,
      lanyard: typeof value.lanyard === 'boolean' ? value.lanyard : DEFAULT_APPEARANCE.lanyard,
      titleStyle: TITLE_STYLES.some((style) => style.id === value.titleStyle) ? value.titleStyle! : DEFAULT_APPEARANCE.titleStyle,
      // Not isCinemaTheme: that file brings the 3D palettes of all six rooms into every page.
      theme: value.theme && Object.hasOwn(SITE_THEMES, value.theme) ? value.theme : DEFAULT_APPEARANCE.theme,
    }
  } catch {
    return DEFAULT_APPEARANCE
  }
}
