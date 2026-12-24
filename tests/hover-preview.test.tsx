import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HoverPreview } from '@/components/ui/HoverPreview'

vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: null }) }))
vi.mock('next/image', () => ({ default: () => null }))

const movie = { slug: 'phim', name: 'Phim Thử', backdrop: 'a.jpg', poster: 'b.jpg', categories: ['Hài'] }
const enter = (element: Element, pointerType: string) => {
  const event = new MouseEvent('pointerover', { bubbles: true })
  Object.defineProperty(event, 'pointerType', { value: pointerType })
  fireEvent(element, event)
}

describe('hover preview', () => {
  beforeEach(() => { vi.useFakeTimers(); window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as never })
  afterEach(() => vi.useRealTimers())

  it('opens after the mouse rests and closes on Escape', () => {
    render(<HoverPreview movie={movie}><a href="/movie/phim">card</a></HoverPreview>)
    enter(screen.getByText('card'), 'mouse')
    expect(screen.queryByText('Phim Thử')).toBeNull()
    act(() => { vi.advanceTimersByTime(400) })
    expect(screen.getByText('Phim Thử')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByText('Phim Thử')).toBeNull()
  })

  it('ignores touch', () => {
    render(<HoverPreview movie={movie}><a href="/movie/phim">card</a></HoverPreview>)
    enter(screen.getByText('card'), 'touch')
    act(() => { vi.advanceTimersByTime(400) })
    expect(screen.queryByText('Phim Thử')).toBeNull()
  })
})
