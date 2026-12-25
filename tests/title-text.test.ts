import { describe, expect, it, vi } from 'vitest'
import { titleLines, titleScale } from '@/components/effects/TitleText'

vi.mock('@/hooks/useAppearance', () => ({ useAppearance: () => ({ titleStyle: 'default' }) }))

describe('title lines', () => {
  it('keeps short and medium names the same size', () => {
    expect(titleScale('Đu dây trên không')).toBe(titleScale('Những Thảm Hoạ Phiêu Lưu Mới Của Cliff Booth'))
    expect(titleScale('x'.repeat(80))).toBeLessThan(titleScale('x'.repeat(50)))
  })

  it('breaks at spaces and keeps every word', () => {
    expect(titleLines('Dune: Hành Tinh Cát - Phần Ba')).toEqual(['Dune: Hành', 'Tinh Cát -', 'Phần Ba'])
    expect(titleLines('Supercalifragilisticexpialidocious')).toHaveLength(1)
    expect(titleLines('   ')).toEqual([])
  })
})
