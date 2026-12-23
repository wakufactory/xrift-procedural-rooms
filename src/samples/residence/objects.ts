import { visitObjects } from '../../compile/objectTree.ts'
import type { Vec } from '../../compile/space.ts'
import { furniture, furnish } from './furniture.ts'
import { interior, type Interior } from './interior.ts'
import { fixtures, lighting } from './lighting.ts'
import type { Design } from './plan.ts'
import type { RoomObject, RoomTree } from './tree.ts'

// 廊下型モデルだけが持つ、入口から各セットの基準点までの標準距離。
const distances: Record<string, number> = {
  lounge:3.36, library:3.45, dining:3.96, bedroom:4.37, piano:3.48,
  studio:4.36, stereo:4.88, gallery:3.67, garden:3.2, tea:3.92,
}

export function buildObjects(room: Interior, tree: RoomTree,
  design: Pick<Design,'dx'|'dz'|'mirror'> = {dx:0,dz:0,mirror:1}) {
  const window = tree.children.some(o => o.kind === 'lighting' && o.lamp === 'daylight')
  const { b, depth, width, height, facing } = room
  b.wall('z', -facing*(depth/2+0.1), -width/2-0.1, width/2+0.1, height,
    [facing === 1 ? 3 : -3], tree.wall, window ? [{ offset:0, width:5.4, bottom:0.45, height:height-0.9 }] : [])
  if (tree.type === 'atrium' || tree.type === 'long' || tree.type === 'tall') {
    for (const face of b.space.faces) if (!face.surface && face.normal !== 2) face.flexibleDensity = true
  }
  // 入口からの通路を残す自動配置は、子をたどる前に一度だけ床中央のXYZに直す。
  // 明示した position は向かい側の部屋でもそのまま使う。
  const children = tree.children.map((node): RoomObject => {
    if (node.position) return node
    if (node.kind === 'furniture') {
      const distance = distances[node.item] ?? 3.4
      return {...node,position:[facing*design.dx,0,facing*(depth/2-distance-design.dz)]}
    }
    if (node.kind === 'lighting' && node.lamp === 'pendant')
      return {...node,position:[0,0,facing*0.06*depth/6.8]}
    return node
  })
  populateRoom(room,{...tree,children},design.mirror)
}

// 親の移動を合成した XYZ は全ノード共通。向かいの室の自動配置セットだけ形状を半回転する。
export function populateRoom(room: Interior, tree: Pick<RoomTree,'kind'|'id'|'wall'|'children'>, mirror = 1, customBounds = false) {
  const { b, width, depth, height } = room
  const { faces, lights } = b.space
  function inside([x,y,z]: Vec) {
    return Math.abs(x) <= width/2+1e-6 && y >= -1e-6 && y <= height+1e-6 && Math.abs(z) <= depth/2+1e-6
  }
  visitObjects(tree, (node,position) => {
    const first = faces.length, light = lights.length
    emit(node,position)
    // daylight のガラスと窓枠は奥壁の中に作る。
    if (customBounds || (node.kind === 'lighting' && node.lamp === 'daylight')) return
    for (let i=light; i<lights.length; i++) {
      if (!inside(lights[i].position)) throw new Error('Light outside room: '+node.id)
    }
    for (let i=first; i<faces.length; i++) {
      if (!inside(faces[i].min) || !inside(faces[i].max)) throw new Error('Object outside room: '+node.id)
    }
  })

  function emit(node: RoomObject, position: Vec) {
    const preset = node.kind === 'lighting' || node.kind === 'furniture'
    const local = interior(b,room.size,position,preset ? room.facing : 1)
    switch (node.kind) {
      case 'group': return
      case 'lighting': return lighting[node.lamp](fixtures(local))
      case 'furniture': return furniture[node.item](furnish(local,node.fabric,mirror))
      case 'pointLight': return b.space.lights.push({kind:'point',position,power:node.power})
      case 'box': return local.box([0,0,0],node.size,node.color,{collision:node.collision,shadow:node.shadow})
    }
    const parts = furnish(local,'color' in node ? node.color : tree.wall)
    switch (node.kind) {
      case 'table': return parts.table([0,0,0],node.size,node.color)
      case 'chair': return parts.chair([0,0,0],node.direction)
      case 'plant': return parts.plant([0,0,0],node.height)
      case 'vase': return parts.vase([0,0,0])
      case 'cup': return parts.cup([0,0,0],node.color)
    }
  }
}
