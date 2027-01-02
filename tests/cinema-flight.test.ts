import { expect, it } from 'vitest'
import * as THREE from 'three'
import { flyCinemaCamera } from '@/components/cinema/cinema-camera'

it('starts outside the room and ends in the aisle with the whole screen in front', () => {
  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 100)
  flyCinemaCamera(camera, 0)
  expect(camera.position.x).toBeGreaterThan(5.65)
  flyCinemaCamera(camera, 2) // past the end stays at the end
  expect(camera.position.x).toBeCloseTo(0)
  camera.updateMatrixWorld()
  for (const [x, y] of [[-4.9, 1.6], [4.9, 6.4]]) {
    const corner = new THREE.Vector3(x, y, -7.15).project(camera)
    expect(Math.max(Math.abs(corner.x), Math.abs(corner.y))).toBeLessThan(1)
  }
})
