import type { Room } from '../../compile/rooms.ts'
import { furniture } from './furniture.ts'
import { lighting } from './lighting.ts'
import { compactItems, plan, sizes, wings, type Design, type RoomPatch } from './plan.ts'

// 初期の抽選を固定し、追加分は24室単位で別のシードを使う。
const batch = wings * 6
export const maxRooms = 48
export type RoomState = { count: number, edits: Record<number, RoomPatch> }
export type RoomAction =
  | { kind: 'add', patch?: RoomPatch }
  | { kind: 'change', number: number, patch: RoomPatch }
export type EditResult = 'ok' | 'occupied' | 'limit' | 'invalid'
export type RoomEditor = {
  count: number
  add(patch?: RoomPatch): EditResult
  change(number: number, patch: RoomPatch): EditResult
}

export function initialState(count = batch): RoomState {
  return { count: Number.isInteger(count) ? Math.max(1, Math.min(count, maxRooms)) : batch, edits: {} }
}

export function roomDesigns(seed: number, state: RoomState) {
  const result: Design[] = []
  for (let start = 0; start < state.count; start += batch) {
    const edits: Record<number, RoomPatch> = {}
    for (let i = 1; i <= batch; i++) {
      const patch = state.edits[start+i]
      if (patch) edits[i] = patch
    }
    result.push(...plan(seed + Math.imul(start/batch, 0x9e3779b9), true, edits))
  }
  return result.slice(0, state.count)
}

const own = (obj: object, key: unknown) =>
  typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key)
function validPatch(patch: RoomPatch) {
  return patch && typeof patch === 'object' && !Array.isArray(patch) &&
    Object.entries(patch).every(([key,v]) => {
      if (key === 'type') return own(sizes,v)
      if (key === 'item') return own(furniture,v)
      if (key === 'lamp') return own(lighting,v)
      return (key === 'wall' || key === 'fabric') && typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
    })
}

export function validState(seed: number, state: RoomState) {
  if (!state || !Number.isInteger(state.count) || state.count < 1 || state.count > maxRooms ||
      !state.edits || typeof state.edits !== 'object' || Array.isArray(state.edits)) return false
  for (const [key, patch] of Object.entries(state.edits)) {
    const n = Number(key)
    if (!Number.isInteger(n) || String(n) !== key || n < 1 || n > state.count || !validPatch(patch)) return false
  }
  return roomDesigns(seed,state).every(d => d.type !== 'compact' || compactItems.includes(d.item))
}

export function editRooms(seed: number, state: RoomState, action: RoomAction, occupied: boolean) {
  const adding = action.kind === 'add'
  if (adding && state.count >= maxRooms) return 'limit'
  const count = state.count + Number(adding)
  const n = adding ? count : action.number
  if (!Number.isInteger(n) || n < 1 || n > count || !validPatch(action.patch ?? {})) return 'invalid'
  if (!adding && occupied) return 'occupied'
  const edits = action.patch ? { ...state.edits, [n]: { ...state.edits[n], ...action.patch } } : state.edits
  const next = { count, edits }
  return validState(seed,next) ? next : 'invalid'
}

// 視点だけでなく入口にかかるプレイヤーの半径も含める。座標は建物ローカル。
export function inRoom(room: Room, position: {x: number, y: number, z: number}, margin = 0.45) {
  const { min, max } = room.bounds
  return position.x >= min[0]-margin && position.x <= max[0]+margin &&
    position.y >= min[1]-0.1 && position.y <= max[1]+0.1 &&
    position.z >= min[2]-margin && position.z <= max[2]+margin
}
