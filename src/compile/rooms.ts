import type { GroupKind, SceneRoot, Transform } from './scene.ts'
import type { Box, Face, Space, Vec } from './space.ts'

// Floor の境界・開口は建物座標。配置済み区画は原点とベイク元のローカル区画を参照する。
export type Room = {
  id: string
  bounds: Box
  areas?: Box[]
  space: Space
  shell?: Box[]
  stoneOrigin?: Vec
  rotation?: number
  local?: Room
  position?: Vec
}
export type Portal = Box & { from: string, to: string, axis: 0 | 2, sign: 1 | -1 }
// 踏面と独立した連続斜面。Z軸まわりに回転した薄い箱の上面を歩く。
export type Ramp = { position: Vec, halfExtents: Vec, angle: number, yaw?: number }
export type Placement = Transform & { kind: 'room' | 'hall' | 'stairs' }
// 屋外は開口の接続先になるが、室内用ライトマップと矩形の在室判定は持たない。
// 窓は視線だけを通す。歩ける開口を列挙する Floor.portals には含めない。
export type Exterior = { id: string, space: Space, windows: Portal[], insidePanes: Face[] }
export type Floor = { scene?: SceneRoot<Placement,GroupKind>, rooms: Room[], portals: Portal[], colliders: Box[], ramps?: Ramp[], exterior?: Exterior }

// Rapier は中心と半寸法をそれぞれ float32 に丸める。共有辺を両側の箱が
// 必ず含むように、水平2軸だけ丸めた中心から遠い側の端まで確保する。
export function colliderPose({min,max}: Box) {
  const position = max.map((v,i)=>(v+min[i])/2) as Vec
  const halfExtents = max.map((v,i)=>{
    const half = (v-min[i])/2
    if (i===1) return half
    const center = Math.fround(position[i])
    return Math.max(half,center-Math.fround(min[i]),Math.fround(v)-center)
  }) as Vec
  return {position,halfExtents}
}
