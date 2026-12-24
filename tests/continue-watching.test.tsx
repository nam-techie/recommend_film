import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ContinueWatching } from '@/components/sections/ContinueWatching'

const state = vi.hoisted(() => ({ carousel: true, count: 5 }))
vi.mock('next/dynamic', () => ({ default: () => () => null }))
vi.mock('next/image', () => ({ default: () => null }))
vi.mock('@/hooks/useShowcase', () => ({ useCarouselScreen: () => state.carousel, useNearViewport: () => [() => undefined, false] }))
vi.mock('@/hooks/useWatchProgress', () => ({ useWatchProgress: () => ({ records: Object.fromEntries(Array.from({ length: state.count }, (_, i) => [`p${i}`, { movieSlug: `p${i}`, movieTitle: `Phim ${i}`, episodeId: 'e 1', episodeName: 'Tập 01', serverName: 'Vietsub', currentTime: 65, duration: 600, percentage: 10, completed: false, updatedAt: 100 - i }])) }) }))

const resume = () => screen.getAllByRole('link', { name: /Xem tiếp|Phim 0/ }).map((link) => link.getAttribute('href'))

describe('continue watching', () => {
  it('shows the carousel with a resume link for the middle film and every film reachable', () => {
    state.carousel = true; state.count = 5
    render(<ContinueWatching />)
    expect(resume()).toContain('/movie/p0?watch=1&episode=e%201&t=65')
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
  })

  it('keeps the plain grid when there are too few films to loop', () => {
    state.carousel = true; state.count = 2
    render(<ContinueWatching />)
    expect(screen.queryByRole('listitem')).toBeNull()
    expect(screen.getByText('Phim 1')).toBeTruthy()
  })
})
