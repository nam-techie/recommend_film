import { describe, expect, it } from 'vitest'
import { DEFAULT_APPEARANCE, parsePreferences, TITLE_STYLES } from '@/lib/appearance'
import { PLAN_CAPABILITIES } from '@/lib/monetization'

describe('appearance tiers', () => {
  it('gives free the basics and Ultra everything', () => {
    expect(PLAN_CAPABILITIES.normal.appearance).toMatchObject({ showcases: [], textEffects: [], lanyard: 'none', liquidGlass: false })
    expect(PLAN_CAPABILITIES.ultra.appearance.textEffects).toEqual(TITLE_STYLES.slice(1).map((style) => style.id))
    for (const id of PLAN_CAPABILITIES.premium.appearance.showcases) expect(PLAN_CAPABILITIES.ultra.appearance.showcases).toContain(id)
  })

  it('ignores broken or tampered stored preferences', () => {
    expect(parsePreferences('not json')).toEqual(DEFAULT_APPEARANCE)
    expect(parsePreferences('{"titleStyle":"<script>","effects":"yes","lanyard":false}')).toEqual({ ...DEFAULT_APPEARANCE, lanyard: false })
    for (const theme of ['"toString"', '"pink"', '7']) expect(parsePreferences(`{"theme":${theme}}`)).toEqual(DEFAULT_APPEARANCE)
    expect(parsePreferences('{"theme":"neon"}').theme).toBe('neon')
  })
})
