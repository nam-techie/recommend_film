import type { TextEffectId } from './plan-capability-types'

export type TitleStyle = 'default' | TextEffectId
export interface AppearancePreferences {
  effects: boolean
  lanyard: boolean
  titleStyle: TitleStyle
}

export const DEFAULT_APPEARANCE: AppearancePreferences = { effects: true, lanyard: true, titleStyle: 'default' }

export const TITLE_STYLES: ReadonlyArray<{ id: TitleStyle; label: string; hint: string }> = [
  { id: 'default', label: 'Mặc định', hint: 'Chữ đậm, rõ' },
  { id: 'masked', label: 'Masked Heading', hint: 'Ảnh phim chạy trong lòng chữ' },
  { id: 'depth', label: 'Depth Text', hint: 'Chữ nổi khối 3D' },
  { id: 'fuzzy', label: 'Fuzzy Text', hint: 'Chữ nhiễu sóng' },
  { id: 'rotating', label: 'Rotating Text', hint: 'Chữ xoay đổi tên' },
]

// Stored values come from the browser, so check every field instead of trusting the shape.
export function parsePreferences(raw: string | null): AppearancePreferences {
  try {
    const value = JSON.parse(raw || '{}') as Partial<AppearancePreferences>
    return {
      effects: typeof value.effects === 'boolean' ? value.effects : DEFAULT_APPEARANCE.effects,
      lanyard: typeof value.lanyard === 'boolean' ? value.lanyard : DEFAULT_APPEARANCE.lanyard,
      titleStyle: TITLE_STYLES.some((style) => style.id === value.titleStyle) ? value.titleStyle! : DEFAULT_APPEARANCE.titleStyle,
    }
  } catch {
    return DEFAULT_APPEARANCE
  }
}
