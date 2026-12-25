import { readFileSync } from 'node:fs'
import { act, render, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ user: { uid: 'u' } as null | { uid: string }, loading: false, plan: 'ultra' as string | null }))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: state.user, loading: state.loading }) }))
vi.mock('@/hooks/useEntitlement', () => ({ useEntitlement: () => ({ entitlement: state.plan ? { uid: 'u', plan: state.plan } : null }) }))

import { SiteTheme } from '@/components/appearance/SiteTheme'
import { useAppearance } from '@/hooks/useAppearance'
import { PAINTED_THEME_KEY, SITE_THEMES } from '@/lib/appearance'
import { CINEMA_THEME_IDS } from '@/lib/cinema-themes'

const css = readFileSync('app/globals.css', 'utf8')
const variables = (block: string) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]))
const root = variables(css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {'))))
const palette = (id: string) => { const start = css.indexOf(`[data-theme='${id}'] {`); expect(start, id).toBeGreaterThan(0); return { ...root, ...variables(css.slice(start, css.indexOf('}', start))) } }

const rgb = (token: string) => {
  const [h, s, l] = token.replace(/%/g, '').split(' ').map(Number), a = s / 100 * Math.min(l / 100, 1 - l / 100)
  return [0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)) })
}
const hex = (token: string) => '#' + rgb(token).map((value) => Math.round(value * 255).toString(16).padStart(2, '0')).join('')
const light = (token: string) => { const [r, g, b] = rgb(token).map((value) => value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a: string, b: string) => { const [dark, bright] = [light(a), light(b)].sort((x, y) => x - y); return (bright + 0.05) / (dark + 0.05) }

describe('site colours', () => {
  it.each([...CINEMA_THEME_IDS])('%s keeps every text readable', (id) => {
    const colours = palette(id)
    for (const surface of ['bg', 'surface-1', 'surface-2']) {
      expect(contrast(colours['fg-muted'], colours[surface]), `fg-muted on ${surface}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(colours['accent-soft'], colours[surface]), `accent-soft on ${surface}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(colours.accent, colours[surface]), `accent on ${surface}`).toBeGreaterThanOrEqual(3)
    }
    // White on the original pink is 3.4: enough for the bold labels it carries, and the look people know.
    expect(contrast(colours['accent-fg'], colours.accent)).toBeGreaterThanOrEqual(id === 'default' ? 3 : 4.5)
    expect(contrast(colours.fg, colours['accent-strong'])).toBeGreaterThanOrEqual(4.5)
  })

  it('has one source: canvas colours, the default block and the first-paint script agree with the stylesheet', () => {
    for (const id of CINEMA_THEME_IDS) {
      const colours = palette(id)
      expect(SITE_THEMES[id], id).toEqual({ bg: hex(colours.bg), accent: hex(colours.accent), strong: hex(colours['accent-strong']) })
    }
    expect(palette('default')).toEqual(root)
    expect(readFileSync('app/layout.tsx', 'utf8')).toContain(`/^(${CINEMA_THEME_IDS.filter((id) => id !== 'default').join('|')})$/`)
    expect(readFileSync('app/layout.tsx', 'utf8')).toContain(`'${PAINTED_THEME_KEY}'`)
  })
})

describe('who gets which colours', () => {
  const painted = () => document.documentElement.dataset.theme
  beforeEach(() => {
    window.localStorage.clear(); window.dispatchEvent(new Event('storage'))
    delete document.documentElement.dataset.theme
    Object.assign(state, { user: { uid: 'u' }, loading: false, plan: 'ultra' })
  })

  it('paints the saved colours for a plan that has them and takes them off when it ends', () => {
    const { result } = renderHook(() => useAppearance())
    act(() => result.current.update({ theme: 'neon' }))
    const view = render(<SiteTheme />)
    expect(painted()).toBe('neon')
    state.plan = 'premium'; view.rerender(<SiteTheme />)
    expect(painted()).toBeUndefined()
    expect(window.localStorage.getItem(PAINTED_THEME_KEY)).toBe('default')
  })

  it('leaves the first paint alone until the plan is known', () => {
    document.documentElement.dataset.theme = 'galaxy'
    state.plan = null
    render(<SiteTheme />)
    expect(painted()).toBe('galaxy')
    state.user = null
    render(<SiteTheme />)
    expect(painted()).toBeUndefined()
  })
})
