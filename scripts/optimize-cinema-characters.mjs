import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, weld, simplify, textureCompress } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { stat } from 'node:fs/promises'

// Keep the supplied originals intact. These derivatives are for the character pilot.
await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
for (const name of ['male', 'female', 'male_vip', 'female_vip']) {
  const source = `public/3d/${name}_3d.glb`
  const target = `public/3d/${name}_3d.optimized.glb`
  const document = await io.read(source)
  const triangles = () => document.getRoot().listMeshes().reduce((sum, mesh) => sum + mesh.listPrimitives().reduce((n, p) => n + (p.getIndices()?.getCount() || 0) / 3, 0), 0)
  const before = triangles()
  await document.transform(dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.035, error: 0.008 }), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 84 }))
  await io.write(target, document)
  console.log(JSON.stringify({ source, target, trianglesBefore: before, trianglesAfter: triangles(), bytes: (await stat(target)).size }))
}
