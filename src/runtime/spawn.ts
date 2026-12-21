import type { Floor } from '../compile/rooms.ts'
import type { Vec } from '../compile/space.ts'

export function spawnPose(floor: Floor, startRoom?: number, startStair?: number): { position: Vec, yaw: number } {
  const door = startRoom === undefined ? undefined : floor.portals.find(p => p.to === 'room-' + startRoom)
  if (door) {
    const position: Vec = [(door.min[0]+door.max[0])/2,door.min[1]+0.03,(door.min[2]+door.max[2])/2]
    const from = floor.rooms.find(r => r.id === door.from)
    const depth = from ? from.bounds.max[door.axis]-from.bounds.min[door.axis] : Infinity
    position[door.axis] -= door.sign*Math.min(3.1,depth*0.8)
    return { position, yaw: door.axis === 0 ? (door.sign > 0 ? 270 : 90) : (door.sign > 0 ? 180 : 0) }
  }
  const stair = floor.portals.find(p => p.to === 'stairs-' + startStair)
  if (stair) {
    return {
      position: [stair.min[0]-stair.sign*3, stair.min[1]+0.03, (stair.min[2]+stair.max[2])/2],
      yaw: stair.sign > 0 ? 270 : 90,
    }
  }
  // 先頭の廊下の幅中央、端の壁から1m。Three.jsの前方（−Z）を廊下の奥（+X）へ向ける。
  const { min, max } = floor.rooms[0].bounds
  return { position: [min[0]+1, min[1]+0.03, (min[2]+max[2])/2], yaw: 270 }
}
