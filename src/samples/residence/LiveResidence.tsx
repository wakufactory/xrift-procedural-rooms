import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type ReactNode, type Ref } from 'react'
import { useThree } from '@react-three/fiber'
import { useInstanceState, useUsers } from '@xrift/world-components'
import { Group, Vector3 } from 'three'
import type { Floor } from '../../compile/rooms.ts'
import { compileResidence, type Residence } from './layout.ts'
import { editRooms, initialState, inRoom, roomDesigns, validState,
  type EditResult, type RoomAction, type RoomEditor, type RoomState } from './edits.ts'
import { RoomControls } from './RoomControls.tsx'

export function LiveResidence({ seed, count, controls, editorRef, children }: {
  seed: number, count?: number, controls?: boolean, editorRef?: Ref<RoomEditor>,
  children: (floor: Floor) => ReactNode
}) {
  const root = useRef<Group>(null)
  const camera = useThree(s => s.camera)
  const users = useUsers()
  const initial = useMemo(() => initialState(count), [count])
  const [shared, share] = useInstanceState<RoomState>('residence-rooms-v1-'+seed,initial)
  const state = useMemo(() => validState(seed,shared) ? shared : initial, [seed,shared,initial])
  const designs = useMemo(() => roomDesigns(seed,state), [seed,state])
  const previous = useRef<Residence | undefined>(undefined)
  const built = useMemo(() => compileResidence(designs,true,previous.current), [designs])
  const latest = useRef(state)
  useLayoutEffect(() => {
    previous.current = built
    latest.current = state
  }, [built,state])

  function send(action: RoomAction): EditResult {
    let occupied = false
    if (action.kind === 'change') {
      const room = built.entries.get('room-'+action.number)?.room
      const group = root.current
      if (room && group) {
        const point = new Vector3()
        const margin = 0.45 / group.getWorldScale(new Vector3()).x
        const inside = (p: {x:number,y:number,z:number}) =>
          inRoom(room,group.worldToLocal(point.copy(p)),margin)
        occupied = inside(camera.getWorldPosition(new Vector3())) ||
          (users.localUser !== null && inside(users.getLocalMovement().position)) ||
          users.remoteUsers.some(user => {
            const movement = users.getMovement(user.id)
            return !movement || inside(movement.position)
          })
      }
    }
    const next = editRooms(seed,latest.current,action,occupied)
    if (typeof next === 'string') return next
    latest.current = next
    share(next)
    return 'ok'
  }
  const editor: RoomEditor = {
    count: state.count,
    add: patch => send({ kind: 'add',patch }),
    change: (number,patch) => send({ kind: 'change',number,patch }),
  }
  useImperativeHandle(editorRef, () => editor)
  return <group ref={root}>
    {children(built.floor)}
    {controls && <RoomControls editor={editor} designs={designs} portals={built.floor.portals} />}
  </group>
}
