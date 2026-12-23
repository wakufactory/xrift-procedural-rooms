import type { RefObject } from 'react'
import { useThree } from '@react-three/fiber'
import { useUsers } from '@xrift/world-components'
import { type Group, Vector3 } from 'three'
import type { Room } from '../compile/rooms.ts'
import { inRoom } from './editing.ts'

export function useOccupied(root: RefObject<Group | null>) {
  const camera = useThree(s => s.camera)
  const users = useUsers()
  return function occupied(rooms: Pick<Room,'bounds'>[]) {
    const group = root.current
    if (!group || !rooms.length) return false
    const point = new Vector3()
    const margin = 0.45 / group.getWorldScale(new Vector3()).x
    function inside(p: {x:number,y:number,z:number}) {
      group!.worldToLocal(point.copy(p))
      return rooms.some(room => inRoom(room,point,margin))
    }
    return inside(camera.getWorldPosition(new Vector3())) ||
      (users.localUser !== null && inside(users.getLocalMovement().position)) ||
      users.remoteUsers.some(user => {
        const movement = users.getMovement(user.id)
        return !movement || inside(movement.position)
      })
  }
}
