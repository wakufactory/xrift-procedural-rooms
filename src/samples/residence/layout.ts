import { Builder, type Box, type Emitter, type Normal, type Vec } from '../../compile/space.ts'
import type { Floor, Room } from '../../compile/rooms.ts'
import { furniture, furnish } from './furniture.ts'
import * as boxes from './boxFurniture.ts'
import { fixtures, lighting } from './lighting.ts'
import { glow, hallHeight, interior, iron, ivory } from './interior.ts'
import { plan, type Design } from './plan.ts'
import { connectStairs, stairEntrance, storeyHeight } from './stairs.ts'

const wingColors = ['#326465', '#955036', '#40547b', '#74613d']
const length = 21.3

function surfaces(b: Builder, left: number, right: number, z0: number, z1: number, height: number) {
  b.face([left, 0, z0], [right, 0, z1], 2, '#cec6b7', 'stone')
  b.face([left, height, z0], [right, height, z1], -2, ivory)
}

// 色板だけを廊下に結合する。文字は壁から廊下側へ出し、色板との間も空ける。
function numberPlate(hall: Builder, x: number, side: number, number: number, color: string) {
  const cx = x-side*2.1, y = 1.58, z = (side > 0 ? 3.6 : 0)-side*0.008
  const halfWidth = 0.79*0.75/2
  hall.face([cx-halfWidth,y-0.18,z], [cx+halfWidth,y+0.18,z], side > 0 ? -3 : 3, color, 'unlit')
  hall.space.signs.push({
    text: String(number).padStart(2,'0'), position: [cx,y,z-side*0.005],
    yaw: side > 0 ? Math.PI : 0, fontSize: 0.32, color: ivory,
  })
}

// 廊下に渡す代表光だけは階のローカル座標でも保持し、再利用時の高さの丸め誤差を防ぐ。
function copyLight(light: Emitter): Emitter {
  const copy: Emitter = { ...light, position: [...light.position], span: undefined }
  if (light.target) copy.target = [...light.target]
  return copy
}

function near(box: Box, bounds: Box) {
  return box.min.every((v, i) => v <= bounds.max[i]+0.7 && box.max[i] >= bounds.min[i]-0.7)
}

export function residence(seed: number, mode: 'varied' | 'flat' | 'standard' | 'boxes' = 'varied'): Floor {
  return compileResidence(plan(seed, mode === 'varied' || mode === 'flat'), mode !== 'boxes', undefined, mode === 'varied').floor
}

// 部屋と廊下で別々の入力を比較し、再利用できる区画は同じ参照で返す。
type Entry = { key: string, room: Room, localLight?: Emitter }
export type Residence = { floor: Floor, entries: Map<string, Entry> }

// 部屋のレシピは階ごとに床をY=0として作る。壁・影・面で共有する座標は一度だけ持ち上げる。
function raiseLevel(floor: Floor, y: number, previous?: Residence) {
  if (!y) return
  const moved = new Set<Vec>()
  function lift(point: Vec) {
    if (moved.has(point)) return
    point[1] += y
    moved.add(point)
  }
  function box({min,max}: Box) { lift(min); lift(max) }
  for (const room of floor.rooms) {
    if (previous?.entries.get(room.id)?.room === room) continue
    box(room.bounds)
    const { faces, blockers, lights } = room.space
    room.space.colliders.forEach(box)
    blockers.forEach(box)
    for (const face of faces) {
      box(face)
      const s = face.surface
      if (s) lift(s.kind === 'sphere' ? s.center : s.kind === 'cylinder' ? s.base : s.origin)
    }
    for (const sign of room.space.signs) lift(sign.position)
    for (const light of lights) {
      lift(light.position)
      if (light.target) lift(light.target)
    }
  }
  floor.portals.forEach(box)
  floor.colliders.forEach(box)
}

export function compileResidence(designs: Design[], detailed = true, previous?: Residence, stacked = true): Residence {
  if (!designs.length) throw new Error('At least one room is required')
  const floor: Floor = { rooms: [], portals: [], colliders: [], ramps: [] }
  const entries = new Map<string, Entry>()
  const perLevel = stacked ? 12 : designs.length
  for (let start = 0; start < designs.length; start += perLevel) {
    const level = start/perLevel
    const above = start+perLevel < designs.length
    const part = compileLevel(designs.slice(start,start+perLevel), detailed, previous, level, above, entries)
    raiseLevel(part, level*storeyHeight, previous)
    floor.rooms.push(...part.rooms)
    floor.portals.push(...part.portals)
    floor.colliders.push(...part.colliders, ...part.rooms.flatMap(r => r.space.colliders))
    if (above) {
      const id = 'stairs-'+(level+1)
      const room = connectStairs(floor,level,part.rooms.find(r => r.id === 'hall-'+(level*2+2))!,
        id,previous?.entries.get(id)?.room)
      entries.set(id,{key:id,room})
    }
  }
  return { floor, entries }
}

function compileLevel(designs: Design[], detailed: boolean, previous: Residence | undefined,
  level: number, above: boolean, entries: Map<string, Entry>): Floor {
  const wings = Math.ceil(designs.length / 6)
  // 偶数階は奥側から手前へ増築する。次の廊下を追加しても既存室は動かさない。
  const reverse = level%2 === 1
  const first = reverse ? 2-wings : 0
  const indexOf = (wing: number) => level*2 + (reverse ? wings-1-wing : wing)
  const hallId = (wing: number) => 'hall-' + (indexOf(wing)+1)
  const originX = (wing: number) => (first+wing)*length
  const hallSpan = (wing: number) => ({left: originX(wing)-7, right: originX(wing)+14.1})
  const floor: Floor = { rooms: [], portals: [], colliders: [] }
  const shell = new Builder()
  const halls = Array.from({ length: wings }, () => new Builder())
  const stripOffsets = [-4.5,0,4.5,9,12.65]
  const end = originX(wings)-7.1
  // 共通の床で段差をなくし、天井は廊下と各室に分ける。
  const maxDepth = Math.max(...designs.map(d => d.depth))
  shell.solid([originX(0)-7.2,-0.2,-0.4-maxDepth], [end+0.1,0,4+maxDepth])
  shell.solid([originX(0)-7.2,hallHeight,-0.2], [end+0.1,hallHeight+0.2,3.8])
  for (const side of [-1,1]) {
    const row = halls.flatMap((_,wing) => Array.from({length:3},(_,i) =>
      designs[(indexOf(wing)-level*2)*6 + (side < 0 ? 0 : 3) + i]))
    const entry = side < 0 ? -0.2 : 3.8
    for (let i = 0; i <= row.length; i++) {
      // 共有壁は長い側・高い側まで伸ばす。各室に見せる面だけを個別に生成する。
      const x = originX(0)+(i-1)*7.1
      const depth = Math.max(row[i-1]?.depth ?? 0, row[i]?.depth ?? 0)
      const height = Math.max(row[i-1]?.height ?? 0, row[i]?.height ?? 0)
      if (!depth) continue
      shell.solid([x-0.1,0,Math.min(entry,entry+side*depth)], [x+0.1,height,Math.max(entry,entry+side*depth)])
    }
  }

  function divide(wall: Builder, a: Builder, b: Builder, normal: Normal, innerHeight = hallHeight) {
    for (const face of wall.space.faces) {
      const inner = face.normal === normal
      const limit = inner ? innerHeight : hallHeight
      // 壁の表裏と衝突用の箱は座標を共有しているので、上端だけコピーして切る。
      if (face.max[1] > limit) face.max = [face.max[0],limit,face.max[2]]
      ;(inner ? b : a).space.faces.push(face)
    }
    shell.space.colliders.push(...wall.space.colliders)
    shell.space.blockers.push(...wall.space.blockers)
  }

  // 室の間隔には左右10cmずつの壁厚も含む。廊下側の表示面だけを内法に収め、
  // 隣の階段室や仕切りへ張り出させない。衝突・遮蔽用の箱は元の厚みを保つ。
  function fitHallWall(wall: Builder, wing: number, side: 1 | -1) {
    const {left,right} = hallSpan(wing)
    for (const face of wall.space.faces) {
      if (face.normal !== -3*side) continue
      if (face.min[0] < left) face.min = [left,face.min[1],face.min[2]]
      if (face.max[0] > right) face.max = [right,face.max[1],face.max[2]]
    }
  }

  function makeRoom(wing: number, column: number, side: 1 | -1, number: number, design: Design) {
    const x = originX(wing) + (column-0.5)*7.1
    const left = x-3.45, right = x+3.45
    const entry = side === -1 ? -0.2 : 3.8
    const { depth, height, doorHeight } = design
    const back = entry+side*depth
    const z0 = Math.min(entry,back), z1 = Math.max(entry,back)
    const b = new Builder(), hall = halls[wing]
    const id = 'room-' + number
    const key = JSON.stringify([detailed, x, level, design])
    const old = previous?.entries.get(id)
    const cached = old?.key === key ? old : undefined
    const base: Room = cached?.room ?? { id, bounds: { min: [left,0,z0], max: [right,height,z1] }, space: b.space }
    const entryData: Entry = cached ?? {key,room:base}
    entries.set(id,entryData)
    floor.rooms.push(base)
    shell.solid([left,height,z0],[right,height+0.2,z1])
    if (!cached) {
      surfaces(b, left, right, z0, z1, height)
      b.face([left,0,z0], [left,height,z1], 1, ivory)
      b.face([right,0,z0], [right,height,z1], -1, ivory)
    }
    const door = new Builder()
    door.wall('z', entry-side*0.1, left-0.1, right+0.1, Math.max(height,hallHeight), [3,-3], ivory,
      [{ offset: 0, width: 3.4, height: doorHeight }])
    fitHallWall(door,wing,side)
    divide(door, hall, b, side < 0 ? -3 : 3, height)
    hall.face([x-1.7,0,entry-Math.max(0,side*0.2)], [x+1.7,0,entry-Math.min(0,side*0.2)], 2, '#cec6b7', 'stone')
    numberPlate(hall, x, side, number, wingColors[indexOf(wing) % wingColors.length])
    floor.portals.push({ from: hallId(wing), to: id, axis: 2, sign: side,
      min: [x-1.7,0,entry], max: [x+1.7,doorHeight,entry] })
    if (entryData.localLight) {
      hall.space.lights.push(copyLight(entryData.localLight))
      return
    }
    // 室内は自室の境界だけで遮蔽が決まる。隣の天井や共通床の延長で再ベイクしない。
    b.solid([left,-0.2,z0-0.2],[right,0,z1+0.2], false)
    b.solid([left,height,z0],[right,height+0.2,z1], false)
    b.solid([left-0.2,0,z0],[left,height,z1], false)
    b.solid([right,0,z0],[right+0.2,height,z1], false)
    b.solid([left,hallHeight,-0.2],[right,hallHeight+0.2,3.8], false)
    b.space.blockers.push(...door.space.blockers)
    const room = interior(b, x, entry, side, depth, height)
    const kit = fixtures(room, design.wall, design.lamp === 'daylight', detailed)
    // 大きな部屋で収まらない場合は壁と天井だけ密度を抑え、床と家具は原寸の解像度を維持する。
    if (design.type === 'atrium' || design.type === 'long' || design.type === 'tall') {
      for (const face of b.space.faces) {
        if (!face.surface && face.normal !== 2) face.flexibleDensity = true
      }
    }
    lighting[design.lamp](kit)
    if (!detailed) boxes.furniture[design.item](boxes.furnish(room, design))
    else furniture[design.item](furnish(room, design))
    // 廊下には各室の代表光のみを渡す。
    entryData.localLight = copyLight(b.space.lights[0])
    hall.space.lights.push({ ...b.space.lights[0], span: undefined })
    b.space.lights.push(...hall.space.lights.slice(0, stripOffsets.length).filter(l => Math.abs(l.position[0]-x) < 4.5))
  }

  for (const [wing, hall] of halls.entries()) {
    const origin = originX(wing), {left,right} = hallSpan(wing)
    const last = wing === wings-1
    const corridor: Room = { id: hallId(wing), space: hall.space,
      bounds: { min: [left,0,-0.2], max: [last ? right : right+0.2,hallHeight,3.8] } }
    floor.rooms.push(corridor)
    surfaces(hall, left, right, 0, 3.6, hallHeight)
    if (!wing) {
      if (reverse ? above : level > 0) stairEntrance(hall,left,-1,level,reverse)
      else hall.wall('x', left-0.1, 0, 3.6, hallHeight, [1], ivory)
    }
    if (last) {
      if (reverse ? level > 0 : above) stairEntrance(hall,right,1,level,!reverse)
      else hall.wall('x', right+0.1, 0, 3.6, hallHeight, [-1], ivory)
    }
    for (const dx of stripOffsets) {
      const x = origin+dx, w = dx > 12 ? 2.4 : 3.92
      hall.block([x-w/2,3.53,1.69], [x+w/2,hallHeight,1.91], iron, glow)
      hall.face([x-w/2+0.05,3.52,1.73], [x+w/2-0.05,3.52,1.87], -2, '#f4fbff', 'unlit')
      hall.space.lights.push({ kind: 'strip', position: [x,3.47,1.8], span: [w-0.22,0,0], power: [5,5.6,6] })
    }
    for (let i = 0; i < 6; i++) {
      const index = (indexOf(wing)-level*2)*6+i
      const design = designs[index]
      if (design) {
        makeRoom(wing, i%3, i < 3 ? -1 : 1, level*12+index+1, design)
      } else {
        // 空き区画は開口なしの壁で塞ぐ。追加時に同じ位置を入口に置き換える。
        const x = origin+(i%3-0.5)*7.1
        const closed = new Builder()
        closed.wall('z', i < 3 ? -0.1 : 3.7, x-3.55, x+3.55, hallHeight, [i < 3 ? 3 : -3], ivory)
        fitHallWall(closed,wing,i < 3 ? -1 : 1)
        for (const face of closed.space.faces) {
          if (!face.surface) face.flexibleDensity = true
          hall.space.faces.push(face)
        }
        shell.space.colliders.push(...closed.space.colliders)
        shell.space.blockers.push(...closed.space.blockers)
      }
    }
    if (last) continue
    // 通路を交互にずらし、4区画を直線で見通せないようにする。
    const wall = new Builder(), offset = wing%2 ? -0.9 : 0.9
    const low = 1+offset, high = 2.6+offset
    wall.wall('x', right+0.1, 0, 3.6, hallHeight, [-1,1], wingColors[indexOf(wing) % wingColors.length],
      [{ offset, width: 1.6, height: 2.85 }])
    divide(wall, hall, halls[wing+1], 1)
    hall.face([right,0,low], [right+0.2,0,high], 2, '#cec6b7', 'stone')
    floor.portals.push({ from: corridor.id, to: hallId(wing+1), axis: 0, sign: 1,
      min: [right+0.2,0,low], max: [right+0.2,2.85,high] })
  }
  floor.colliders = shell.space.colliders
  floor.rooms = floor.rooms.map(base => {
    const { id, space, bounds } = base
    if (entries.has(id)) return base
    const nearby = shell.space.blockers.filter(box => near(box,bounds))
    // 床や共有壁が遠方へ延びても、区画とAOの半径に届く部分が同じなら再利用できる。
    const localBoxes = nearby.map(box => [
      box.min.map((v,i) => Math.max(v,bounds.min[i]-0.7)),
      box.max.map((v,i) => Math.min(v,bounds.max[i]+0.7)),
    ])
    const key = JSON.stringify([bounds, space.faces, space.signs, space.lights, localBoxes])
    const old = previous?.entries.get(id)
    const room = old?.key === key ? old.room
      : { ...base, space: { ...space, blockers: space.blockers.concat(nearby) } }
    entries.set(id, { key, room })
    return room
  })
  return floor
}
