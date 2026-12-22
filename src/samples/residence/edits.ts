import type { Room } from '../../compile/rooms.ts'
import { unwrap } from '../../lighting/atlas.ts'
import { compileResidence } from './layout.ts'
import { defaultLayout, extendLayout, fitsLayout, readLayout, sceneTree, type Layout, type SceneTree } from './scene.ts'
import { color, own, roomTree, validObjects, type RoomTree } from './tree.ts'
import { furniture } from './furniture.ts'
import { lighting } from './lighting.ts'
import { compactItems, plan, sizes, wings, type Design, type RoomPatch } from './plan.ts'

// 初期の抽選を固定し、追加分は24室単位で別のシードを使う。
const batch = wings * 6
export const maxRooms = 48
export type RoomState = { count: number, edits: Record<number, RoomPatch>, layout?: Layout }
export type RoomAction =
  | { kind: 'add', patch?: RoomPatch }
  | { kind: 'change', number: number, patch: RoomPatch }
export type EditResult = 'ok' | 'occupied' | 'limit' | 'invalid'
export type RoomEditor = {
  count: number
  getScene(): SceneTree
  setScene(tree: SceneTree): EditResult
  getRoom(number: number): RoomTree | undefined
  setRoom(tree: RoomTree): EditResult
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

// 返すツリーと共有状態を切り離し、setRoom 前の編集を他の処理から隠す。
export function getRoom(seed: number, state: RoomState, number: number) {
  if (!Number.isInteger(number) || number < 1 || number > state.count) return
  return structuredClone(roomTree(number,roomDesigns(seed,state)[number-1]))
}

export function replaceRoom(tree: RoomTree): RoomAction | undefined {
  if (!tree || tree.kind !== 'room' || typeof tree.id !== 'string' || !/^room-[1-9][0-9]*$/.test(tree.id)) return
  const { type, wall, children } = tree
  return {kind:'change',number:Number(tree.id.slice(5)),patch:{type,wall,children}}
}

function validPatch(patch: RoomPatch) {
  return patch && typeof patch === 'object' && !Array.isArray(patch) &&
    Object.entries(patch).every(([key,v]) => {
      if (key === 'type') return own(sizes,v)
      if (key === 'item') return own(furniture,v)
      if (key === 'lamp') return own(lighting,v)
      if (key === 'children') return Array.isArray(v) && validObjects(v)
      return (key === 'wall' || key === 'fabric') && color(v)
    })
}

// 同じ編集を送信・受信するときや別室だけが変わったとき、展開と UV 検証を繰り返さない。
// 室ごとに直近の検査済み設計だけを記録し、生成したメッシュやアトラスは保持しない。
const checked = new Map<number,string>()
function validDesigns(designs: Design[]) {
  // 南側のセットは半回転するため、編集した室を常に1号室として検査すると壁際の判定が逆になる。
  // 同じ廊下の6室を一度だけ展開し、実際の向きで変更分の境界とUVを検査する。
  for (let start=0; start<designs.length; start+=6) {
    let wing: ReturnType<typeof compileResidence> | undefined
    for (let i=start; i<Math.min(start+6,designs.length); i++) {
      const d = designs[i]
      if (d.type === 'compact' && d.children.some(o => o.kind === 'furniture' && !compactItems.includes(o.item))) return false
      if (d.children.every(o => (o.kind === 'furniture' || o.kind === 'lighting') && !o.position && !o.children?.length)) continue
      const key = JSON.stringify(d)
      if (checked.get(i+1) === key) continue
      try {
        wing ??= compileResidence(designs.slice(start,start+6))
        const {space} = wing.entries.get('room-'+(i-start+1))!.room.local!
        unwrap(space.faces)
      } catch {
        return false
      }
      checked.set(i+1,key)
    }
  }
  return true
}

export function validState(seed: number, state: RoomState) {
  if (!state || !Number.isInteger(state.count) || state.count < 1 || state.count > maxRooms ||
      !state.edits || typeof state.edits !== 'object' || Array.isArray(state.edits)) return false
  for (const [key, patch] of Object.entries(state.edits)) {
    const n = Number(key)
    if (!Number.isInteger(n) || String(n) !== key || n < 1 || n > state.count || !validPatch(patch)) return false
  }
  if (state.layout !== undefined) {
    try { readLayout(state.layout,state.count) } catch { return false }
  }
  const designs = roomDesigns(seed,state)
  return (!state.layout || fitsLayout(state.layout,designs)) && validDesigns(designs)
}

// 従来の編集は小さい差分のまま共有。ツリー指定後は入口ボタンも同じノードを更新する。
function mergePatch(seed: number, state: RoomState, n: number, patch: RoomPatch): RoomPatch {
  const merged = { ...state.edits[n], ...patch }
  if (!merged.children) return merged
  const children = structuredClone(merged.children)
  const lights = children.find(o => o.kind === 'lighting')
  const furnishing = children.find(o => o.kind === 'furniture')
  if (patch.lamp) {
    if (lights) lights.lamp = patch.lamp
    else children.unshift({id:'lighting',kind:'lighting',lamp:patch.lamp})
  }
  if (furnishing) {
    if (patch.item) furnishing.item = patch.item
    if (patch.fabric) furnishing.fabric = patch.fabric
  } else if (patch.item) {
    const fabric = merged.fabric ?? roomDesigns(seed,{...state,count:n})[n-1].fabric
    children.push({id:'furniture',kind:'furniture',item:patch.item,fabric})
  }
  merged.children = children
  delete merged.item
  delete merged.lamp
  delete merged.fabric
  return merged
}

export function editRooms(seed: number, state: RoomState, action: RoomAction, occupied: boolean) {
  const adding = action.kind === 'add'
  if (adding && state.count >= maxRooms) return 'limit'
  const count = state.count + Number(adding)
  const n = adding ? count : action.number
  if (!Number.isInteger(n) || n < 1 || n > count || !validPatch(action.patch ?? {})) return 'invalid'
  if (!adding && occupied) return 'occupied'
  const patch = action.patch
  const edits = patch ? {...state.edits,[n]: mergePatch(seed,state,n,patch)} : state.edits
  const next: RoomState = { count, edits }
  if (state.layout) next.layout = adding ? extendLayout(state.layout,count) : state.layout
  return validState(seed,next) ? next : 'invalid'
}

export function getScene(seed: number, state: RoomState) {
  return sceneTree(roomDesigns(seed,state),state.layout)
}

// 位置と室内を一括で確定する。変更のないプリセットの展開結果は共有データに入れない。
export function replaceScene(seed: number, state: RoomState, tree: SceneTree): RoomState | undefined {
  const designs = roomDesigns(seed,state)
  const next: RoomState = {count:state.count,edits:{...state.edits}}
  try {
    const layout = readLayout(tree,state.count,room => {
      const n = Number(room.id.slice(5))
      const {type,wall,children} = room
      const patch = {type,wall,children}
      if (!validPatch(patch)) throw new Error('Invalid room')
      const d = designs[n-1]
      if (d.type!==type || d.wall!==wall || JSON.stringify(children)!==JSON.stringify(d.children))
        next.edits[n] = mergePatch(seed,state,n,patch)
    })
    // 既定配置なら以前と同じ短い状態を送る。
    if (JSON.stringify(layout)!==JSON.stringify(readLayout(defaultLayout(state.count),state.count))) next.layout = layout
    if (validState(seed,next)) return next
  } catch { return }
}

// 視点だけでなく入口にかかるプレイヤーの半径も含める。座標は建物ローカル。
export function inRoom(room: Room, position: {x: number, y: number, z: number}, margin = 0.45) {
  const { min, max } = room.bounds
  return position.x >= min[0]-margin && position.x <= max[0]+margin &&
    position.y >= min[1]-0.1 && position.y <= max[1]+0.1 &&
    position.z >= min[2]-margin && position.z <= max[2]+margin
}
