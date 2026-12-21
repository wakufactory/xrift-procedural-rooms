import type { Model } from './samples/models.ts'
import type { BakeMode } from './render/Building.tsx'

// XRift公開版と開発版の既定値。変更したら再ビルドしてアップロードする。
export const worldConfig = {
  // residence | floorplan (plan.json) | simple | gallery | flat | standard
  model: 'floorplan',
  bakeMode: 'gpu', // gpu | cpu
  culling: true,
} satisfies { model: Model, bakeMode: BakeMode, culling: boolean }
