import type { Box, Emitter, Space, Vec } from './space.ts'
import type { Room } from './rooms.ts'

export type Transform = { id: string, position: Vec }
export type SceneGroup<T> = Transform & { kind: 'group', children: (SceneGroup<T> | T)[] }
export type SceneRoot<T> = Transform & { kind: 'scene', children: (SceneGroup<T> | T)[] }

export const add = (a: Vec,b: Vec): Vec => [a[0]+b[0],a[1]+b[1],a[2]+b[2]]
export const subtract = (a: Vec,b: Vec): Vec => [a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export const same = (a: Vec,b: Vec) => a.every((v,i) => Math.abs(v-b[i]) < 1e-8)

// ルームで探索を止める。室内の children はベイク時に visitObjects で展開する。
export function scenePositions<T extends Transform & {kind:'room'|'hall'|'stairs'}>(scene: SceneRoot<T>) {
  const result = new Map<string,Vec>()
  function walk(node: SceneRoot<T> | SceneGroup<T>, parent: Vec) {
    const here = add(parent,node.position)
    for (const child of node.children) {
      if (child.kind === 'group') walk(child,here)
      else result.set(child.id,add(here,child.position))
    }
  }
  walk(scene,[0,0,0])
  return result
}

export function shiftBox<T extends Box>(box: T, offset: Vec): T {
  return {...box,min:add(box.min,offset),max:add(box.max,offset)}
}

export function shiftLight(light: Emitter, offset: Vec): Emitter {
  const copy = {...light,position:add(light.position,offset)}
  if (light.target) copy.target = add(light.target,offset)
  return copy
}

// 共有頂点に破壊的な変更を加えない。半径・方向・辺ベクトルは平行移動しない。
export function shiftSpace(space: Space, offset: Vec): Space {
  const move = (p: Vec) => add(p,offset)
  return {
    ...space,
    faces: space.faces.map(face => {
      const copy = shiftBox(face,offset)
      const s = copy.surface
      if (s) copy.surface = s.kind === 'sphere' ? {...s,center:move(s.center)}
        : s.kind === 'cylinder' ? {...s,base:move(s.base)} : {...s,origin:move(s.origin)}
      return copy
    }),
    blockers: space.blockers.map(b => shiftBox(b,offset)),
    colliders: space.colliders.map(b => shiftBox(b,offset)),
    lights: space.lights.map(l => shiftLight(l,offset)),
    signs: space.signs.map(s => ({...s,position:move(s.position)})),
  }
}

// 描画・ベイクは local を使う。既存の平面図や検査用の建物座標の面は要求時だけ生成する。
export function placeRoom(local: Room, position: Vec, old?: Room): Room {
  if (old?.local === local && old.position && same(old.position,position)) return old
  let projected: Space | undefined
  return {
    id:local.id, local, position, bounds:shiftBox(local.bounds,position),
    get space() { return projected ??= shiftSpace(local.space,position) },
  }
}
