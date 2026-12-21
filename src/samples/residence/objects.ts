import { visitObjects } from '../../compile/objectTree.ts'
import type { Vec } from '../../compile/space.ts'
import { furniture, furnish } from './furniture.ts'
import { interior, type Interior } from './interior.ts'
import { fixtures, lighting } from './lighting.ts'
import type { Design } from './plan.ts'
import type { RoomObject, RoomTree } from './tree.ts'

// ローカル位置は入口から [右, 上, 奥]。親子の平行移動を合成してから室内のXYZ座標に変換する。
function translated(room: Interior, [x,y,d]: Vec) {
  const [center,,entry] = room.point(x,d,0)
  return interior(room.b,center,entry,room.side,room.depth,room.height,y)
}

export function buildObjects(room: Interior, tree: RoomTree,
  design: Pick<Design,'dx'|'dz'|'mirror'|'fabric'> = {dx:0,dz:0,mirror:1,fabric:tree.wall}) {
  const window = tree.children.some(o => o.kind === 'lighting' && o.lamp === 'daylight')
  const { b, point, depth, center, height, side } = room
  b.wall('z', point(0, depth+0.1, 0)[2], center-3.55, center+3.55, height,
    [side < 0 ? 3 : -3], tree.wall, window ? [{ offset: 0, width: 5.4, bottom: 0.45, height: height-0.9 }] : [])
  // 壁と天井の密度だけを調整する。家具の面を追加する前に印を付ける。
  if (tree.type === 'atrium' || tree.type === 'long' || tree.type === 'tall') {
    for (const face of room.b.space.faces) {
      if (!face.surface && face.normal !== 2) face.flexibleDensity = true
    }
  }
  populateRoom(room,tree,design)
}

// 平面図で四壁を作った室でも、同じ家具・照明の生成コードを使う。
// centeredWidth を指定すると、室内座標は床中央からの [X,Y,Z]。室内の南端を基準に北へ奥行きを取る。
export function populateRoom(room: Interior, tree: Pick<RoomTree,'kind'|'id'|'wall'|'children'>,
  design: Pick<Design,'dx'|'dz'|'mirror'|'fabric'> = {dx:0,dz:0,mirror:1,fabric:tree.wall},
  centeredWidth?: number) {
  const kit = fixtures(room)
  // 生成した面の実寸で判定し、各家具のサイズを検査用に二重定義しない。
  const { faces } = room.b.space
  const entry = room.point(0,0,0)[2]
  function inside([x,y,z]: Vec) {
    const d = (z-entry)*room.side
    return Math.abs(x-room.center) <= (centeredWidth ?? 6.9)/2+1e-6 && y >= -1e-6 && y <= room.height+1e-6 && d >= -1e-6 && d <= room.depth+1e-6
  }
  visitObjects(tree, (node,position) => {
    const first = faces.length
    const [x,y,z] = position
    const preset = node.kind === 'furniture'
    emit(node, centeredWidth === undefined ? position : [x,y,(preset ? 0 : room.depth/2)-z])
    // 壁に埋め込む窓と器具は室内の範囲に限定しない。
    if (centeredWidth === undefined && (node.kind === 'lighting' || (preset && !node.position))) return
    for (let i = first; i < faces.length; i++) {
      if (!inside(faces[i].min) || !inside(faces[i].max)) throw new Error('Object outside room: '+node.id)
    }
  })

  function emit(node: RoomObject, position: Vec) {
    switch (node.kind) {
      case 'group': return
      case 'lighting': return lighting[node.lamp](kit)
      case 'furniture': {
        const local = node.position ? translated(room,position) : room
        const style = {...design, fabric: node.fabric}
        return furniture[node.item](furnish(local,style))
      }
      case 'pointLight': {
        const [x,y,d] = position
        if (!inside(room.point(x,d,y))) throw new Error('Light outside room: '+node.id)
        return kit.bulb(x,d,y,node.power)
      }
    }
    const local = translated(room,position)
    const parts = furnish(local,{ dx:0, dz:0, mirror:1, fabric:'color' in node ? node.color : design.fabric })
    switch (node.kind) {
      case 'box': {
        const [w,h,d] = node.size
        return local.box(0,0,0,w,d,h,node.color,{collision:node.collision,shadow:node.shadow})
      }
      case 'table': {
        const [w,h,d] = node.size
        return parts.table(0,0,w,d,h,node.color)
      }
      case 'chair': return parts.chair(0,0,node.direction)
      case 'plant': return parts.plant(0,0,node.height)
      case 'vase': return parts.vase(0,0,0)
      case 'cup': return parts.cup(0,0,0,node.color)
    }
  }
}
