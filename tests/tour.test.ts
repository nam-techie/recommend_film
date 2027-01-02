import { existsSync } from 'node:fs'
import { expect, it } from 'vitest'
import { placeNote } from '@/components/tour/AnnotatedShot'
import { coverOf, FEATURES } from '@/components/tour/features'
import shots from '@/components/tour/shots.json'

it('has every picture, and every note stays inside its picture without covering what it points at', () => {
  for (const feature of FEATURES) {
    expect(existsSync(`public${coverOf(feature)}`), feature.id).toBe(true)
    for (const step of feature.steps) for (const picture of Object.values(shots[step.shot])) {
      const where = `${step.shot} ${picture.width}`, note = placeNote(picture, step.note), [, y, , h] = picture.box
      expect(existsSync(`public${picture.src}`), where).toBe(true)
      expect(note.left, where).toBeGreaterThanOrEqual(0)
      expect(note.left + note.width, where).toBeLessThanOrEqual(picture.width)
      expect(note.top, where).toBeGreaterThanOrEqual(0)
      expect(note.top > y + h || note.top < y, where).toBe(true)
    }
  }
})
