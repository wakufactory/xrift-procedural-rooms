import { add } from '../src/compile/scene.ts'
import { turn } from '../src/compile/turn.ts'
import { footprint,edge,flat,point,outline } from '../src/samples/floorplan/shape.ts'
import { singleBuilding } from '../src/samples/floorplan/world.ts'
import { stairRoom } from '../src/samples/floorplan/stairs.ts'
import { spawnPose } from '../src/runtime/spawn.ts'
import type { Floor } from '../src/compile/rooms.ts'
import type { PlanRoom,PlanTree } from '../src/samples/floorplan/tree.ts'
import type { WorldTree } from '../src/samples/floorplan/world.ts'
import type { Vec } from '../src/compile/space.ts'

// 平面図はワールド座標。室内カーソルだけは回転を戻し、そのままJSONに転記できるようにする。
export function views(tree:WorldTree|PlanTree,floor:Floor) {
  const multi = tree.kind==='world'
  const world = multi ? tree : singleBuilding(tree)
  const spawn = spawnPose(floor).position
  const layers = world.children.flatMap(b=>b.children.map(level=>{
    const prefix = b.id+'/'+level.id+'/'
    const y = world.position[1]+level.position[1]
    function drawRoom(r:PlanRoom,stairs=false) {
      const id = !multi ? r.id : stairs ? b.id+'/'+r.id : prefix+r.id
      const room = floor.rooms.find(o=>o.id===id)!
      const position = room.position!
      const areas = (room.areas ?? [room.bounds]).map(flat)
      const lines = outline(areas)
      const windows = r.openings.filter(h=>h.kind==='window').map(h=>{
        const side = edge(footprint(r)[h.area ?? 0],h.side)
        const u = (side.start+side.end)/2+h.offset
        const at = (v:number) => add(position,turn(point(side,v,0),b.rotation))
        return {a:at(u-h.width/2),b:at(u+h.width/2),transparent:h.transparent!==false}
      })
      return {id,label:r.id,position,areas,lines,windows,rotation:b.rotation,height:r.height,
        wall:stairs?'#e6cc9e':r.wall,t:level.wallThickness}
    }
    const rooms = level.children.map(n=>drawRoom(n))
    for (const s of b.stairs) if (s.from===level.id || s.to===level.id) rooms.push(drawRoom(stairRoom(b,s).node,true))
    return {title:multi?b.id+' / '+level.id+'　Y '+level.position[1]+' m':'平屋',y,rooms}
  }))
  if (multi) layers.unshift({title:'全棟の地上階',y:world.position[1],rooms:layers.filter(l=>l.y===world.position[1]).flatMap(l=>l.rooms)})
  return layers.filter(l=>l.rooms.length).map(l=>{
    const portals = floor.portals.filter(p=>Math.abs(p.min[1]-l.y)<1e-6 && l.rooms.some(r=>r.id===p.from))
    const show = (p:Vec)=>l.rooms.some(r=>r.areas.some(a=>p[0]>=a.x && p[0]<=a.X && p[2]>=a.z && p[2]<=a.Z))
    return {...l,portals,spawn:Math.abs(spawn[1]-l.y)<0.1 && show(spawn) ? spawn : null}
  })
}
