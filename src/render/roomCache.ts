import type { Room } from '../compile/rooms.ts'

// Roomの参照はコンパイラが入力に変更のない場合だけ維持する。
// 途中のジョブも完成したテクスチャも同じ単位で引き継ぐ。
export function roomCache<T extends { room: Room, dispose(): void }>(create: (room: Room) => T) {
  let active = new Map<string,T>()
  function sync(rooms: Room[]) {
    const next = new Map<string,T>()
    const added: T[] = []
    const removed: T[] = []
    try {
      for (const placed of rooms) {
        const room = placed.local ?? placed
        const old = active.get(room.id)
        if (old?.room === room) next.set(room.id,old)
        else {
          const item = create(room)
          added.push(item)
          next.set(room.id,item)
        }
      }
    } catch (error) {
      for (const item of added) item.dispose()
      throw error
    }
    for (const [id,item] of active) {
      if (next.get(id) !== item) {
        removed.push(item)
        item.dispose()
      }
    }
    active = next
    return { added, removed, rooms: [...active.values()] }
  }
  return { sync, dispose: () => sync([]) }
}
