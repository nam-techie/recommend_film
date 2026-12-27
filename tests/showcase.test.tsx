import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Showcase } from '@/components/sections/Showcase'

const state = vi.hoisted(() => ({ enabled: false }))
vi.mock('@/hooks/useShowcase', () => ({ useShowcase: () => state.enabled, useNearViewport: () => [() => undefined, false] }))
vi.mock('@/components/sections/MovieSection', () => ({ MovieSection: () => <p>plain rail</p> }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const movies = [{ slug: 'a', name: 'Phim A' }, { slug: 'b', name: 'Phim B' }] as never

describe('showcase', () => {
  it('falls back to the plain rail without the plan or screen for it', () => {
    state.enabled = false
    render(<Showcase kind="depth" title="Hàng" movies={movies} />)
    expect(screen.getByText('plain rail')).toBeTruthy()
  })

  it('keeps every title reachable as a link when the effect is on', () => {
    state.enabled = true
    render(<Showcase kind="depth" title="Hàng" movies={movies} />)
    expect(screen.queryByText('plain rail')).toBeNull()
    expect(screen.getByRole('link', { name: 'Phim B' }).getAttribute('href')).toBe('/movie/b')
  })
})
