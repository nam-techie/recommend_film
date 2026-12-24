import { describe, expect, it, vi } from 'vitest'
import { titleLines } from '@/components/effects/TitleText'

vi.mock('@/hooks/useAppearance', () => ({ useAppearance: () => ({ titleStyle: 'default' }) }))

describe('title lines', () => {
  it('breaks at spaces and keeps every word', () => {
    expect(titleLines('Dune: Hành Tinh Cát - Phần Ba')).toEqual(['Dune: Hành', 'Tinh Cát -', 'Phần Ba'])
    expect(titleLines('Supercalifragilisticexpialidocious')).toHaveLength(1)
    expect(titleLines('   ')).toEqual([])
  })
})
