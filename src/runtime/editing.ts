import type { Room } from '../compile/rooms.ts'

export type EditResult = 'ok' | 'occupied' | 'limit' | 'invalid'

// 視点だけでなく入口にかかるプレイヤーの半径も含める。座標はワールドのルート基準。
export function inRoom(room: Pick<Room,'bounds'>, position: {x: number, y: number, z: number}, margin = 0.45) {
  const { min, max } = room.bounds
  return position.x >= min[0]-margin && position.x <= max[0]+margin &&
    position.y >= min[1]-0.1 && position.y <= max[1]+0.1 &&
    position.z >= min[2]-margin && position.z <= max[2]+margin
}
