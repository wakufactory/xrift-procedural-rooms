import { shiftBox } from '../../compile/scene.ts'
import { type Vec } from '../../compile/space.ts'
import { box, edge, eps, flat, overlaps, shape } from './shape.ts'
import type { Hole, PlanRoom } from './tree.ts'
import type { FloorTree } from './world.ts'
import type { stairRoom } from './stairs.ts'

export function part(id:string,node:PlanRoom,level:FloorTree,position:Vec,stair?:ReturnType<typeof stairRoom>) {
  if (!Number.isFinite(node.height) || node.height<=0 || !position.every(Number.isFinite) ||
      !(level.slabThickness>0 && level.wallThickness>0)) throw Error('Invalid room dimensions or position: '+id)
  const t = level.wallThickness/2, slab = level.slabThickness
  const {rs,walls,inside,bounds} = shape(node,t)
  const plates = rs.map(r=>shiftBox(box(r,0,node.height),position))
  return {id,node,level,position,stair,rs,inside,bounds,plates,t,slab,
    walls:walls.map(e=>({...e,cuts:[] as Hole[]}))}
}
export type Part = ReturnType<typeof part>
export type Wall = Part['walls'][number]

export function checkParts(parts: Part[]) {
  for (const [i,a] of parts.entries()) for (const b of parts.slice(0,i)) {
    for (const p of a.plates) for (const q of b.plates) {
      if (!overlaps(flat(p),flat(q))) continue
      if (p.min[1]>=q.max[1]+Math.max(a.slab,b.slab)-eps || q.min[1]>=p.max[1]+Math.max(a.slab,b.slab)-eps) continue
      throw Error('Overlapping rooms: '+a.id+', '+b.id)
    }
  }
}

// 指定した矩形の辺での相対位置を、部屋の外周に対応させる。内側の継ぎ目には開口を置けない。
export function locate(r:Part,h:Hole) {
  const area = r.rs[h.area ?? 0]
  if (!area) throw Error('Invalid area: '+r.id)
  const e = edge(area,h.side), u = (e.start+e.end)/2+h.offset
  const wall = r.walls.find(w=>w.side===h.side && Math.abs(w.line-e.line)<eps && u>=w.start && u<=w.end)
  if (!wall) throw Error('Opening outside wall: '+r.id+' '+h.side)
  return {wall,cut:{...h,offset:u}}
}

export function insert(r:Part,w:Wall,h:Hole) {
  const {offset:u,width,height,side} = h
  const where = r.id+' '+side+' @ '+u
  if (u-width/2<=w.innerStart || u+width/2>=w.innerEnd || (h.bottom ?? 0)+height>=r.node.height)
    throw Error('Opening outside wall: '+where)
  for (const old of w.cuts) {
    const d = Math.abs(old.offset-u)
    if (old.kind==='door' && h.kind==='door' && !old.exterior && !h.exterior && d<eps &&
        Math.abs(old.width-width)<eps && Math.abs(old.height-height)<eps && old.bottom===h.bottom) return false
    if (d<=(old.width+width)/2+eps) throw Error('Overlapping openings: '+where)
  }
  w.cuts.push(h)
  return true
}

export function adjacent(parts:Part[],r:Part,w:Wall,h:Hole) {
  const {axis,along} = w, line = r.position[axis]+w.line, center = r.position[along]+h.offset
  const y = r.position[1]+(h.bottom ?? 0)
  for (const o of parts) {
    if (o===r || o.position[1]>=y+h.height-eps || o.position[1]+o.node.height<=y+eps) continue
    const u = center-o.position[along]
    const other = o.walls.find(v=>v.axis===axis && v.sign!==w.sign && Math.abs(o.position[axis]+v.line-line)<eps &&
      u+h.width/2>v.start+eps && u-h.width/2<v.end-eps)
    if (other) return {room:o,wall:other,offset:u}
  }
}
