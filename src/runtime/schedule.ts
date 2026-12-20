import type { Room } from '../compile/rooms.ts'

// 毎フレーム最大1区画。移動中に優先順位が変わったら、途中のベイクを保持して中断する。
export function nextBake<T extends { room: Room, bounds?: Room['bounds'] }>(
  pending: readonly T[], current: ReadonlySet<string>, visible: ReadonlySet<string>,
  eye: { x: number, y: number, z: number },
) {
  let best: T | undefined, rank = Infinity, distance = Infinity
  for (const item of pending) {
    const { id } = item.room
    const {min,max} = item.bounds ?? item.room.bounds
    const priority = current.has(id) ? 0 : visible.has(id) ? 1 : 2
    const d = (eye.x - (min[0] + max[0]) / 2) ** 2 +
      (eye.y - (min[1] + max[1]) / 2) ** 2 + (eye.z - (min[2] + max[2]) / 2) ** 2
    if (priority < rank || (priority === rank && d < distance)) {
      best = item
      rank = priority
      distance = d
    }
  }
  return best
}
