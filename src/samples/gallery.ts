import { Builder, type Box, type Space, type Vec } from '../compile/space.ts'
import type { Floor, Room } from '../compile/rooms.ts'

export const spawn: Vec = [-3.55, 0.03, 2.9]
const white = '#f2ede2'
const metal = '#393530'
const timber = '#a46740'
const h = 3.6
const fixture = { collision: false, shadow: false, finish: 'unlit' } as const
const sun: Space['sun'] = { direction: [-1, 0.54, -0.32], power: [2.25, 1.8, 1.3] }
const door = { offset: 0, width: 3.4, height: 2.85 }
const centers = [-3.55, 3.55, 10.65]

function daylight(b: Builder) {
  const lights = b.space.lights
  // 西面の連窓。ガラスは光だけを通し、プレイヤーを室内に留める。
  b.wall('x', -7.1, -7, -0.2, h, [1], white,
    [{ offset: 0, width: 5.4, bottom: 0.42, height: 2.8 }])
  b.solid([-7.17, 0.42, -6.3], [-7.12, 3.22, -0.9], true, false)
  b.face([-7.19, 0.42, -6.3], [-7.19, 3.22, -0.9], 1, '#e3f5ff', 'unlit')
  for (let i = 0; i <= 4; i++) {
    const z = -6.3 + i * 1.35
    b.block([-7.16, 0.42, z - 0.04], [-6.97, 3.22, z + 0.04], metal, { collision: false })
    if (i < 4) lights.push({ kind: 'window', position: [-7.1, 1.85, z + 0.675],
      power: [2.3, 2.95, 3.9], span: [0, 2.2, 0] })
  }
}

function comparison(b: Builder, x: number) {
  // 同じ版画と台座を両室に置き、光の色や陰影を比較できるようにする
  b.block([x - 1.28, 0.58, -7], [x + 1.28, 3.02, -6.92], metal, { collision: false })
  b.face([x - 1.24, 0.62, -6.915], [x + 1.24, 2.98, -6.915], 3, '#ffffff', 'print')
  const p = x + 1.98
  b.block([p - 0.34, 0, -3.7], [p + 0.34, h, -3.02], white, { sides: [1, -1, 3, -3] })
  const a = x - 1.58
  b.block([a - 0.48, 0, -4], [a + 0.48, 0.92, -3.04], white, { sides: [1, -1, 2, 3, -3] })
  b.block([a - 0.31, 0.92, -3.83], [a + 0.31, 1.5, -3.21], '#ab4c2c')
  b.block([a - 0.16, 1.5, -3.75], [a + 0.3, 1.92, -3.35], '#284c4a')
  // ベンチと濃色の脚
  b.block([x - 0.92, 0.36, -5.08], [x + 0.92, 0.48, -4.56], timber)
  for (const dx of [-0.71, 0.71]) {
    b.block([x + dx - 0.06, 0, -5.04], [x + dx + 0.06, 0.36, -4.6], metal)
  }
}

function pendant(b: Builder) {
  const lights = b.space.lights
  // 東室の暖色ペンダントと、奥の版画を照らす2灯
  b.block([3.53, 2.63, -2.42], [3.57, h, -2.38], metal, fixture)
  b.block([3.23, 2.53, -2.72], [3.87, 2.65, -2.08], metal, fixture)
  b.block([3.29, 2.31, -2.66], [3.81, 2.53, -2.14], '#ffdf95', fixture)
  lights.push({ kind: 'point', position: [3.55, 2.4, -2.4], power: [5.6, 2.65, 0.88] })
  b.block([1.95, 3.52, -5.32], [5.15, h, -5.22], metal, fixture)
  for (const x of [2.72, 4.38]) {
    b.block([x - 0.1, 3.29, -5.37], [x + 0.1, 3.53, -5.17], metal, fixture)
    b.face([x - 0.08, 3.28, -5.35], [x + 0.08, 3.28, -5.19], -2, '#fff9e6', 'unlit')
    lights.push({ kind: 'spot', position: [x, 3.28, -5.27], target: [x, 1.83, -6.92],
      spread: 0.405, power: [9.5, 7.5, 5.5] })
  }
}

// 新しい4室は入口から奥へ向かう距離で家具と照明を配置する。
function exhibit(b: Builder, index: number, x: number, side: number) {
  const z = (depth: number) => side < 0 ? -0.2 - depth : 3.8 + depth
  function box(dx: number, depth: number, y: number, w: number, d: number, height: number,
    color: string, glow = false) {
    b.block([x + dx - w/2, y, z(depth) - d/2], [x + dx + w/2, y + height, z(depth) + d/2],
      color, glow ? fixture : { collision: y < 2.1 })
  }
  function strip(dx: number, depth: number, width: number, color: string, power: Vec) {
    box(dx, depth, h - 0.08, width, 0.16, 0.08, color, true)
    b.space.lights.push({ kind: 'strip', position: [x + dx, h - 0.13, z(depth)], span: [width, 0, 0], power })
  }

  if (index === 3) {
    // 翡翠色の展示台。高さの違う柱が天井の線状光を遮る。
    strip(0, 2.4, 4.4, '#d4fffa', [7, 12, 12])
    box(0, 4.4, 0, 4.6, 1.4, 0.22, '#c9c5b0')
    for (let i = -2; i <= 2; i++) {
      box(i * 0.88, 4.4 + i * 0.13, 0.22, 0.55, 0.62, 2.5 - Math.abs(i) * 0.78,
        ['#86aba3', '#416f69', '#245853', '#416f69', '#86aba3'][i + 2])
    }
  } else if (index === 4) {
    // 黄土色の門を抜けて奥の光壁へ。
    for (const d of [2.1, 4.25]) {
      for (const dx of [-1.4, 1.4]) box(dx, d, 0, 0.48, 0.48, 2.4, '#b25334')
      box(0, d, 2.4, 3.28, 0.48, 0.46, '#db8452')
    }
    box(0, 6.72, 0.42, 2.4, 0.06, 2.65, '#ffe6af', true)
    b.space.lights.push({ kind: 'window', position: [x, 1.7, z(6.6)], span: [0, 2.3, 0], power: [12, 6, 2.5] })
    strip(0, 1, 3.5, '#ffe1a6', [6, 4, 2])
  } else if (index === 5) {
    // 青と赤の点光源で影の重なりを見る。
    for (const dx of [-2.1, 2.1]) {
      box(dx, 2.7, 2.35, 0.4, 0.4, 0.4, dx < 0 ? '#86d8ff' : '#ff9b86', true)
      b.space.lights.push({ kind: 'point', position: [x + dx, 2.55, z(2.7)],
        power: dx < 0 ? [1, 5, 15] : [15, 2, 1] })
    }
    for (const dx of [-0.85, 0, 0.85]) box(dx, 4, 0, 0.5, 0.5, dx ? 1.35 : 2.3, white)
  } else {
    // 木のルーバーから床に落ちる縞模様。
    for (let i = -4; i <= 4; i++) box(i * 0.54, 4.35, 0, 0.19, 0.52, h, timber)
    box(0, 5.7, 2, 5.3, 0.12, 0.18, '#ffe7bc', true)
    b.space.lights.push({ kind: 'point', position: [x, 2.12, z(5.65)], power: [17, 11, 5] })
    strip(0, 1.2, 2.5, '#fff3d3', [3, 2.5, 1.8])
  }
}

function surfaces(b: Builder, left: number, right: number, back: number, front: number) {
  b.face([left, 0, back], [right, 0, front], 2, '#cec6b7', 'stone')
  b.face([left, h, back], [right, h, front], -2, white)
}

function overlaps(a: Box, b: Box, margin: number) {
  return a.min.every((v, i) => v <= b.max[i] + margin && a.max[i] >= b.min[i] - margin)
}

export function gallery(): Floor {
  const hall = new Builder()
  const shell = new Builder()
  const corridor: Room = { id: 'hall', bounds: { min: [-7, 0, -0.2], max: [14.1, h, 3.8] }, space: hall.space }
  const floor: Floor = { rooms: [corridor], portals: [], colliders: [] }
  // 構造体は一度だけ生成。床のコライダーはすべての入口を継ぎ目なく覆う。
  shell.solid([-7.2, -0.2, -7.2], [14.3, 0, 10.8])
  shell.solid([-7.2, h, -7.2], [14.3, h + 0.2, 10.8])
  surfaces(hall, -7, 14.1, 0, 3.6)
  for (const [x, normal] of [[-7.1, 1], [14.2, -1]] as const) {
    hall.wall('x', x, 0, 3.6, h, [normal], white)
  }
  for (const x of [-4.5, 0, 4.5, 9, 12.65]) {
    const width = x > 12 ? 2.4 : 3.92
    hall.block([x - width/2, 3.53, 1.69], [x + width/2, h, 1.91], metal, fixture)
    hall.face([x - width/2 + 0.05, 3.52, 1.73], [x + width/2 - 0.05, 3.52, 1.87], -2, '#f4fbff', 'unlit')
    hall.space.lights.push({ kind: 'strip', position: [x, 3.47, 1.8], span: [width - 0.22, 0, 0], power: [5, 5.6, 6] })
  }

  for (const side of [-1, 1] as const) {
    const entry = side < 0 ? -0.2 : 3.8
    const back = side < 0 ? -7 : 10.6
    const z0 = Math.min(entry, back), z1 = Math.max(entry, back)
    for (const x of [0, 7.1]) shell.solid([x - 0.1, 0, z0], [x + 0.1, h, z1])
    for (const [column, x] of centers.entries()) {
      const index = column + (side === -1 ? 1 : 4)
      const left = x - 3.45, right = x + 3.45
      const b = new Builder()
      const room: Room = { id: 'room-' + index, bounds: { min: [left, 0, z0], max: [right, h, z1] }, space: b.space }
      floor.rooms.push(room)
      surfaces(b, left, right, z0, z1)
      b.wall('z', back + side * 0.1, left - 0.1, right + 0.1, h, [side < 0 ? 3 : -3],
        [white, white, '#b7d5ca', '#f2d4b6', '#c4c6df', '#edceaa'][index - 1])
      if (index === 1) daylight(b)
      else if (column === 0) b.wall('x', left - 0.1, z0, z1, h, [1], white)
      else b.face([left, 0, z0], [left, h, z1], 1, white)
      if (column === centers.length - 1) b.wall('x', right + 0.1, z0, z1, h, [-1], white)
      else b.face([right, 0, z0], [right, h, z1], -1, white)

      // 入口壁は一度分割し、室内側の面だけを部屋に、見込みと敷居を廊下に割り当てる。
      const inner = side === -1 ? -3 : 3
      const opening = new Builder()
      opening.wall('z', entry - side * 0.1, left - 0.1, right + 0.1, h, [3, -3], white, [door])
      for (const face of opening.space.faces) (face.normal === inner ? b : hall).space.faces.push(face)
      shell.space.colliders.push(...opening.space.colliders)
      shell.space.blockers.push(...opening.space.blockers)
      const lo = x - door.width / 2, hi = x + door.width / 2
      hall.face([lo, 0, entry - Math.max(0, side * 0.2)], [hi, 0, entry - Math.min(0, side * 0.2)], 2, '#cec6b7', 'stone')
      floor.portals.push({ from: corridor.id, to: room.id, axis: 2, sign: side,
        min: [lo, 0, entry], max: [hi, door.height, entry] })

      if (index <= 2) comparison(b, x)
      if (index === 2) pendant(b)
      if (index >= 3) exhibit(b, index, x, side)
    }
  }

  const spaces = [shell.space, ...floor.rooms.map(r => r.space)]
  floor.colliders = spaces.flatMap(s => s.colliders)
  const blockers = spaces.flatMap(s => s.blockers)
  const strips = [...hall.space.lights]
  for (const room of floor.rooms) {
    const { space, bounds } = room
    space.blockers = blockers.filter(box => overlaps(box, bounds, 0.7))
    if (room === corridor) continue
    // 廊下から入る光と、廊下へ漏れる各室の主要光を計算に含める。
    const center = (bounds.min[0] + bounds.max[0]) / 2
    const primary = space.lights[0]
    if (primary) hall.space.lights.push({ ...primary, span: undefined })
    space.lights.push(...strips.filter(l => Math.abs(l.position[0] - center) < 4.5))
    if (room.id === 'room-1') space.sun = sun
  }
  return floor
}
