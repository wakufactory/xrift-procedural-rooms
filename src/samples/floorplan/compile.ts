import type { Floor, Portal, Room } from '../../compile/rooms.ts'
import { placeRoom, scenePositions, shiftBox } from '../../compile/scene.ts'
import { Builder, type Vec } from '../../compile/space.ts'
import { interior, surfaces } from '../residence/interior.ts'
import { populateRoom } from '../residence/objects.ts'
import { sides, type Hole, type PlanRoom, type PlanTree, type Side } from './tree.ts'

const eps = 1e-6
const opposite = { north:'south', south:'north', east:'west', west:'east' } as const

// axis は壁に垂直な軸、along は壁に沿う軸。どの向きでも同じ規則で開口を処理する。
export function wallFrame(node: PlanRoom, side: Side) {
  const axis = side === 'west' || side === 'east' ? 0 : 2
  const along = axis === 0 ? 2 : 0
  const sign = side === 'north' || side === 'west' ? -1 : 1
  const edge = sign*node.size[axis/2]/2
  const half = node.size[along/2]/2
  const point = (u: number,y: number,inset = 0): Vec =>
    axis === 0 ? [edge-sign*inset,y,u] : [u,y,edge-sign*inset]
  return {axis,along,sign,edge,half,point} as const
}

function connect(scene: PlanTree, positions: Map<string,Vec>) {
  const rooms = scene.children
  const portals: Portal[] = []
  const openings = new Map(rooms.map(r => [r, [] as Hole[]]))
  const inset = scene.wallThickness/2
  function insert(r: PlanRoom, hole: Hole) {
    const {half} = wallFrame(r,hole.side)
    const {offset,width,height,side} = hole
    const where = r.id+' '+side+' @ '+offset
    if (Math.abs(offset)+width/2 >= half-inset || (hole.bottom ?? 0)+height >= r.height)
      throw new Error('Opening outside wall: '+where)
    const list = openings.get(r)!
    for (const old of list) {
      if (old.side !== side) continue
      const distance = Math.abs(old.offset-offset)
      // 旧形式のように両室に同じドアを書いた場合も、1枚の Portal にまとめる。
      if (old.kind === 'door' && hole.kind === 'door' && distance < eps &&
          Math.abs(old.width-width) < eps && Math.abs(old.height-height) < eps) return false
      if (distance <= (old.width+width)/2+eps) throw new Error('Overlapping openings: '+where)
    }
    list.push(hole)
    return true
  }

  for (const [i,r] of rooms.entries()) {
    const p = positions.get(r.id)!
    for (const other of rooms.slice(0,i)) {
      const q = positions.get(other.id)!
      if (Math.abs(p[0]-q[0]) < (r.size[0]+other.size[0])/2-eps &&
          Math.abs(p[2]-q[2]) < (r.size[1]+other.size[1])/2-eps)
        throw new Error('Overlapping rooms: '+r.id+', '+other.id)
    }
  }
  for (const r of rooms) {
    const p = positions.get(r.id)!
    for (const h of r.openings) {
      if (!insert(r,h)) continue
      const {axis,along,sign,edge,point} = wallFrame(r,h.side)
      const center = p[along]+h.offset
      const neighbor = rooms.find(other => {
        const q = positions.get(other.id)!
        return other !== r && Math.abs(q[1]-p[1]) < eps &&
          Math.abs(q[axis]-sign*other.size[axis/2]/2-(p[axis]+edge)) < eps &&
          Math.abs(q[along]-center) < (other.size[along/2]+h.width)/2-eps
      })
      if (h.kind === 'window') {
        if (neighbor) throw new Error('Window needs exterior wall: '+r.id+' '+h.side)
        continue
      }
      if (!neighbor) throw new Error('Door has no adjacent room: '+r.id+' '+h.side)
      insert(neighbor,{...h,side:opposite[h.side],offset:center-positions.get(neighbor.id)![along]})
      portals.push(shiftBox({from:r.id,to:neighbor.id,axis,sign,
        min:point(h.offset-h.width/2,0), max:point(h.offset+h.width/2,h.height)},p))
    }
  }
  return { portals, openings }
}

function buildRoom(node: PlanRoom, holes: Hole[], scene: PlanTree, position: Vec): Room {
  const b = new Builder()
  const {id, size:[w,d],height,wall} = node
  const t = scene.wallThickness/2
  const x = w/2-t, z = d/2-t
  surfaces(b,-x,x,-z,z,height)
  b.solid([-w/2,-scene.slabThickness,-d/2],[w/2,0,d/2])
  b.solid([-w/2,height,-d/2],[w/2,height+scene.slabThickness,d/2])

  for (const side of sides) {
    const {axis,sign,edge,half,point} = wallFrame(node,side)
    const normal = axis === 0 ? (sign > 0 ? -1 : 1) : (sign > 0 ? -3 : 3)
    const cuts = holes.filter(h => h.side === side)
    // 隣室と壁芯で接合。各室は内側半分だけを所有し、戸口の見込み面も重ねない。
    b.wall(axis === 0 ? 'x' : 'z',edge-sign*t/2,-half+t,half-t,height,[normal],wall,cuts,t)
    for (const h of cuts) {
      const a = h.offset-h.width/2, c = h.offset+h.width/2
      const lo = sign > 0 ? t : 0, hi = t-lo
      if (h.kind === 'door') {
        b.face(point(a,0,lo),point(c,0,hi),2,'#cec6b7','stone')
      } else {
        const y = h.bottom ?? 0
        b.face(point(a,y),point(c,y+h.height),normal,'#e5f4ff','unlit')
        b.solid(point(a,y,lo),point(c,y+h.height,hi),true,false)
        b.space.lights.push({kind:'window',position:point(h.offset,y+h.height/2,t/2),
          span:[0,h.height*0.8,0], power:[3,4,5]})
      }
    }
  }
  for (const f of b.space.faces) if (!f.surface) f.flexibleDensity = true
  populateRoom(interior(b,0,z,-1,2*z,height),node,undefined,2*x)
  return { id, space:b.space, stoneOrigin:position, bounds:{min:[-w/2,0,-d/2],max:[w/2,height,d/2]} }
}

// 編集済みの Object Tree から、描画・物理・ベイク共通の Floor を再生成する。
export function compilePlanTree(scene: PlanTree): Floor {
  // 変換後にツリーを直接編集した場合も、壊れた寸法や重複IDを描画に渡さない。
  const positions = scenePositions(scene)
  if (!scene.children.length || positions.size !== scene.children.length) throw new Error('Missing or duplicate rooms')
  for (const node of scene.children) {
    if (!node.size.every(v => Number.isFinite(v) && v > scene.wallThickness) ||
        !Number.isFinite(node.height) || node.height <= 0 || !node.position.every(Number.isFinite))
      throw new Error('Invalid room dimensions or position: '+node.id)
  }
  const {portals,openings} = connect(scene,positions)
  const rooms = scene.children.map(node => {
    const p = positions.get(node.id)!
    return placeRoom(buildRoom(node,openings.get(node)!,scene,p),p)
  })
  const colliders = rooms.flatMap(r => r.local!.space.colliders.map(box => shiftBox(box,r.position!)))
  return { scene, rooms, portals, colliders }
}
