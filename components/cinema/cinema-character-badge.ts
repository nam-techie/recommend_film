import * as THREE from 'three'
import type { createCharacterRig } from './cinema-character-rig'

/** From a seat, the bubble of the person in front must not cover the screen. */
export const BADGE_SIZE = { room: 0.28, seat: 0.12 }

/** The scene owns the shared texture; this attachment owns only its sprite material. */
export function attachCharacterBadge(rig: ReturnType<typeof createCharacterRig>, texture: THREE.Texture, memberId: string) {
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: true, depthWrite: false, toneMapped: false })
  const sprite = new THREE.Sprite(material)
  sprite.name = `character-avatar:${memberId}`
  // The head joint is below the crown (.44 up): sit on top of it without hiding the face.
  const resize = (size: number) => { sprite.scale.setScalar(size); sprite.position.set(0, .44 + size / 2, 0) }
  resize(BADGE_SIZE.room)
  rig.mesh.skeleton.getBoneByName('head')!.add(sprite)
  return {
    sprite,
    resize,
    update(next: THREE.Texture) { if (material.map !== next) { material.map = next; material.needsUpdate = true } },
    dispose() { sprite.removeFromParent(); material.dispose() },
  }
}
