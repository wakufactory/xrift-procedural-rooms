import type { Model } from './samples/models.ts'
import type { BakeMode } from './render/Building.tsx'

// XRift公開版と開発版の既定値。変更したら再ビルドしてアップロードする。
export const worldConfig = {
  // residence | live-floorplan | floorplan (world.json)
  model: 'floorplan',
  bakeMode: 'gpu', // gpu | cpu
  culling: true,
  transparentWindows: true,
} satisfies { model: Model, bakeMode: BakeMode, culling: boolean, transparentWindows: boolean }

// 個別指定のない窓と residence の daylight 用。公開版は URL に依存しない。
const mode = import.meta.env?.DEV ? new URLSearchParams(location.search).get('windows') : null
export const transparentWindows: boolean = mode==='opaque' ? false : mode==='transparent' ? true : worldConfig.transparentWindows
