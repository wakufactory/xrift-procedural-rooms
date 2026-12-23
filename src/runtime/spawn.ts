import type { Floor } from '../compile/rooms.ts'
import type { Vec } from '../compile/space.ts'
import { add } from '../compile/scene.ts'
import { turn } from '../compile/turn.ts'

export function spawnPose(floor: Floor, startRoom?: number, startStair?: number): { position: Vec, yaw: number } {
  const matches = (id:string, name:string) => id===name || id.endsWith('/'+name)
  const room = startRoom===undefined ? undefined : floor.portals.find(p=>matches(p.to,'room-'+startRoom))
  // フロアプランでは階段室側から、residence では廊下側から開口を定義する。
  const stair = 'stairs-'+startStair
  const door = room ?? (startStair===undefined ? undefined :
    floor.portals.find(p=>matches(p.from,stair)||matches(p.to,stair)))
  if (door) {
    const reverse = !room && matches(door.from,stair)
    const sign = reverse ? -door.sign : door.sign
    const position: Vec = [(door.min[0]+door.max[0])/2,door.min[1]+0.03,(door.min[2]+door.max[2])/2]
    const from = floor.rooms.find(r => r.id === (reverse ? door.to : door.from))
    const depth = from ? from.bounds.max[door.axis]-from.bounds.min[door.axis] : Infinity
    position[door.axis] -= sign*Math.min(room ? 3.1 : 3,depth*0.8)
    return { position, yaw: door.axis === 0 ? (sign > 0 ? 270 : 90) : (sign > 0 ? 180 : 0) }
  }
  const first = floor.rooms[0], local = first.local ?? first
  const { min, max } = local.areas?.[0] ?? local.bounds
  const start:Vec = [min[0]+Math.min(1,(max[0]-min[0])/2),min[1]+0.03,(min[2]+max[2])/2]
  const angle = first.rotation ?? 0
  return {position:add(first.position ?? [0,0,0],turn(start,angle)),yaw:(270+angle)%360}
}
