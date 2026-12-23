import type { Floor, Placement, Portal, Ramp, Room } from '../../compile/rooms.ts'
import { add, placeRoom, shiftBox, type GroupKind, type SceneGroup } from '../../compile/scene.ts'
import { turn, turnBox, turnNormal } from '../../compile/turn.ts'
import { Builder, type Vec } from '../../compile/space.ts'
import { interior, surfaces } from '../residence/interior.ts'
import { populateRoom } from '../residence/objects.ts'
import { buildExterior, shell } from './exterior.ts'
import { adjacent, checkParts, insert, locate, part, type Part } from './parts.ts'
import { box, contains, eps, flat, overlaps, point, subtractRects } from './shape.ts'
import { stairRoom } from './stairs.ts'
import type { PlanTree } from './tree.ts'
import { singleBuilding, type WorldTree } from './world.ts'

function connect(parts: Part[], outside: string) {
  const portals: Portal[] = [], windows: Portal[] = []
  for (const r of parts) for (const h of r.node.openings) {
    const {wall:w,cut} = locate(r,h)
    if (!insert(r,w,cut)) continue
    const other = adjacent(parts,r,w,cut)
    const where = r.id+' '+w.side
    const y = h.bottom ?? 0
    if (h.kind==='window') {
      if (other) throw Error('Window needs exterior wall: '+where)
      if (h.transparent===false) continue
    } else if (h.exterior) {
      if (other) throw Error('Exterior door needs exterior wall: '+where)
      if (Math.abs(r.position[1])>eps) throw Error('Exterior door above or below ground: '+r.id)
    } else {
      const level = r.stair ? (y ? r.stair.to : r.stair.from) : r.level
      if (!other || other.room.level!==level || other.room.stair ||
          Math.abs(other.room.position[1]-r.position[1]-y)>eps)
        throw Error('Door has no adjacent room: '+where)
      insert(other.room,other.wall,{...h,side:other.wall.side,offset:other.offset,bottom:0})
    }
    const openings = h.kind==='window' ? windows : portals
    openings.push(shiftBox({from:r.id,to:other?.room.id ?? outside,axis:w.axis,sign:w.sign,
      min:point(w,cut.offset-h.width/2,y),max:point(w,cut.offset+h.width/2,y+h.height)},r.position))
  }
  return {portals,windows}
}

function overhead(r: Part, parts: Part[]) {
  const {position,slab,node:{height}} = r
  return parts.filter(p=>p!==r && p.position[1]-p.slab<position[1]+height+slab-eps &&
      p.position[1]>=position[1]+height).flatMap(p=>p.plates.map(q=>flat(shiftBox(q,[-position[0],0,-position[2]]))))
}

function buildRoom(r: Part, above: ReturnType<typeof overhead>, ramps: Ramp[]): Room {
  const b = new Builder()
  const {id,node,t,slab,position} = r
  const {height,wall,size:[w,d]} = node
  for (const a of r.inside) surfaces(b,a.x,a.X,a.z,a.Z,height)
  for (const a of r.rs) {
    const lower = box(a,-slab,0)
    b.solid(lower.min,lower.max)
    const cap = box(a,height,height+slab)
    // 上階の床スラブが重なる部分は上階が物理を所有。天井の遮蔽は各室に残す。
    b.solid(cap.min,cap.max,false)
    for (const piece of subtractRects([a],above)) {
      const c = box(piece,height,height+slab)
      b.solid(c.min,c.max,true,false)
    }
  }
  for (const e of r.walls) {
    const {axis,sign,line,innerStart,innerEnd,cuts} = e
    const normal = axis===0 ? (sign>0 ? -1 : 1) : (sign>0 ? -3 : 3)
    const mid = (innerStart+innerEnd)/2
    b.wall(axis===0?'x':'z',line-sign*t/2,innerStart,innerEnd,height,[normal],wall,
      cuts.map(h=>({...h,offset:h.offset-mid})),t)
    for (const h of cuts) {
      const a = h.offset-h.width/2, c = h.offset+h.width/2, y = h.bottom ?? 0
      const lo = sign>0 ? t : 0, hi = t-lo
      if (h.kind==='door') {
        // 階段の上端の敷居はBuilder.wallの開口下面を利用する。
        if (!y) b.face(point(e,a,0,lo),point(e,c,0,hi),2,'#cec6b7','stone')
      } else {
        // ガラスの表示は外装側で全棟を結合し、この室には衝突と採光だけを残す。
        b.solid(point(e,a,y,lo),point(e,c,y+h.height,hi),true,false)
      }
      if (h.kind==='window' || h.exterior) b.space.lights.push({kind:'window',
        position:point(e,h.offset,y+h.height/2,t/2),span:[0,h.height*0.8,0],power:h.exterior?[4,5,6]:[3,4,5]})
    }
  }
  if (r.stair) for (const ramp of r.stair.build(b))
    ramps.push({...ramp,position:add(position,ramp.position)})
  for (const f of b.space.faces) if (!f.surface) f.flexibleDensity = true
  const start = b.space.faces.length, light = b.space.lights.length
  populateRoom(interior(b,[w-2*t,height,d-2*t]),node,1,!!node.areas)
  if (node.areas) {
    // 外接矩形の角だけでは、Lの欠けた部分に家具がはみ出す場合を検出できない。
    const fits = ([x,y,z]:Vec)=>y>=-eps && y<=height+eps && r.inside.some(a=>contains(a,x,z))
    for (const l of b.space.lights.slice(light)) if (!fits(l.position)) throw Error('Light outside room: '+id)
    for (const f of b.space.faces.slice(start)) {
      const a = flat(f)
      if (!fits(f.min)||!fits(f.max)||subtractRects([{x:a.x-2*eps,z:a.z-2*eps,X:a.X+2*eps,Z:a.Z+2*eps}],r.inside)
        .some(p=>p.X-p.x>3*eps && p.Z-p.z>3*eps)) throw Error('Object outside room: '+id)
    }
  }
  return { id,space:b.space,stoneOrigin:position,bounds:box(r.bounds,0,height),areas:node.areas ? r.rs.map(a=>box(a,0,height)) : undefined }
}

type Group = SceneGroup<Placement,GroupKind>
export type CompiledPlan = {
  floor: Floor
  entries: Map<string,{key:string,room:Room}>
}

export function compileWorldTree(world: WorldTree, shortIds=false): Floor {
  return compileWorldUpdate(world,undefined,shortIds).floor
}

// 前回と同じローカル区画を返すと roomCache がメッシュ、進行中のベイク、完成済みの
// ライトマップをそのまま使える。開口は隣室から挿入されるものも含めて比較する。
export function compileWorldUpdate(world: WorldTree, prior?: CompiledPlan, shortIds=false): CompiledPlan {
  const entries: CompiledPlan['entries'] = new Map()
  const scene: NonNullable<Floor['scene']> = {kind:'scene',id:world.id,position:world.position,children:[]}
  const floor: Floor = {scene,rooms:[],colliders:[],portals:[],ramps:[]}
  const ids = new Set<string>()
  const shells = []
  const windows: Portal[] = []
  let outside = 'outside'
  const levels = world.children.flatMap(b=>b.children)
  if (!levels.length) throw Error('Missing floors')
  const mapId = (prefix:string,id:string) => shortIds ? id : prefix+'/'+id
  for (const building of world.children) {
    const {id,position,rotation} = building
    const origin = add(world.position,position)
    if (position[1]!==0 || !origin.every(Number.isFinite)) throw Error('Invalid building position: '+id)
    const group:Group = {kind:'building',id,position,rotation,children:[]}
    scene.children.push(group)
    const parts: Part[] = []
    for (const level of building.children) {
      const layer:Group = {kind:'floor',id:level.id,position:level.position,children:[]}
      group.children.push(layer)
      if (!level.children.length) throw Error('Missing or duplicate rooms')
      for (const node of level.children) {
        const key = mapId(id+'/'+level.id,node.id)
        parts.push(part(key,node,level,add(level.position,node.position)))
        layer.children.push({...node,id:key})
      }
    }
    for (const spec of building.stairs) {
      const stair = stairRoom(building,spec)
      const key = mapId(id,spec.id)
      parts.push(part(key,stair.node,stair.from,spec.position,stair))
      group.children.push({kind:'stairs',id:key,position:spec.position})
    }
    for (const p of parts) {
      if (ids.has(p.id)) throw Error('Missing or duplicate rooms: '+p.id)
      ids.add(p.id)
      while (ids.has(outside)) outside+='-'
    }
    checkParts(parts)
    const links = connect(parts,outside)
    function project(p: Portal): Portal {
      const normal = turnNormal(p.axis===0?p.sign:p.sign===1?3:-3,rotation)
      return {...shiftBox(turnBox(p,rotation),origin),axis:Math.abs(normal)===1?0:2,sign:normal>0?1:-1}
    }
    floor.portals.push(...links.portals.map(project))
    windows.push(...links.windows.map(project))
    const ramps: Ramp[] = []
    const previous = floor.rooms.length
    for (const p of parts) {
      const above = overhead(p,parts)
      // 窓の透明度は外装だけに反映する。室内のベイクと衝突形状は再利用できる。
      const key = JSON.stringify([p.node,p.t,p.slab,p.position,p.walls.map(w=>w.cuts),above],
        (name,value)=>name==='transparent' ? undefined : value)
      // 階段室の生成には斜面の登録も伴う。
      const old = !p.stair ? prior?.entries.get(p.id) : undefined
      const local = old?.key===key ? old.room.local! : buildRoom(p,above,ramps)
      const placed = placeRoom(local,add(origin,turn(p.position,rotation)),old?.room,rotation)
      entries.set(p.id,{key,room:placed})
      for (let i=0;i<previous;i++) {
        const other = floor.rooms[i]
        if ((placed.areas ?? [placed.bounds]).some(a=>(other.areas ?? [other.bounds]).some(b=>overlaps(flat(a),flat(b)))))
          throw Error('Overlapping buildings: '+p.id+', '+other.id)
      }
      floor.rooms.push(placed)
      floor.colliders.push(...local.space.colliders.map(b=>shiftBox(turnBox(b,rotation),placed.position!)))
    }
    for (const ramp of ramps) floor.ramps!.push({...ramp,position:add(origin,turn(ramp.position,rotation)),
      yaw:(ramp.yaw ?? 0)+rotation*Math.PI/180})
    shells.push(shell(parts,origin,rotation))
  }
  floor.exterior = buildExterior(outside,world,floor.rooms,shells,windows)
  floor.colliders.push(...floor.exterior.space.colliders)
  return {floor,entries}
}

export function compilePlanTree(scene: PlanTree | WorldTree): Floor {
  return scene.kind==='world' ? compileWorldTree(scene) : compileWorldTree(singleBuilding(scene),true)
}
