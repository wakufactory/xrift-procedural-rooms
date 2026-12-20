import type { SceneRoot, Transform } from './scene.ts'
import type { Box, Space, Vec } from './space.ts'

// Floor の境界・開口は建物座標。配置済み区画は原点とベイク元のローカル区画を参照する。
export type Room = {
  id: string
  bounds: Box
  space: Space
  shell?: Box[]
  stoneOrigin?: Vec
  local?: Room
  position?: Vec
}
export type Portal = Box & { from: string, to: string, axis: 0 | 2, sign: 1 | -1 }
// 踏面と独立した連続斜面。Z軸まわりに回転した薄い箱の上面を歩く。
export type Ramp = { position: Vec, halfExtents: Vec, angle: number }
export type Placement = Transform & { kind: 'room' | 'hall' | 'stairs' }
export type Floor = { scene?: SceneRoot<Placement>, rooms: Room[], portals: Portal[], colliders: Box[], ramps?: Ramp[] }
