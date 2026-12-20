import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type ReactNode, type Ref } from 'react'
import { useThree } from '@react-three/fiber'
import { useInstanceState, useUsers } from '@xrift/world-components'
import { Group, Vector3 } from 'three'
import { same } from '../../compile/scene.ts'
import type { SceneTree } from './scene.ts'
import type { Floor, Room } from '../../compile/rooms.ts'
import { compileResidence, type Residence } from './layout.ts'
import { editRooms, getRoom, replaceRoom, getScene, replaceScene, initialState, inRoom, roomDesigns, validState,
  type EditResult, type RoomAction, type RoomEditor, type RoomState } from './edits.ts'
import { RoomControls } from './RoomControls.tsx'

export function LiveResidence({ seed, count, controls, editorRef, configureScene, children }: {
  seed: number, count?: number, controls?: boolean, editorRef?: Ref<RoomEditor>,
  configureScene?: (scene: SceneTree) => void,
  children: (floor: Floor) => ReactNode
}) {
  const root = useRef<Group>(null)
  const camera = useThree(s => s.camera)
  const users = useUsers()
  const initial = useMemo(() => {
    const state = initialState(count)
    if (!configureScene) return state
    const scene = getScene(seed,state)
    configureScene(scene)
    const next = replaceScene(seed,state,scene)
    if (!next) throw new Error('Invalid initial scene')
    return next
  }, [seed,count,configureScene])
  const [shared, share] = useInstanceState<RoomState>('residence-rooms-v1-'+seed,initial)
  const state = useMemo(() => validState(seed,shared) ? shared : initial, [seed,shared,initial])
  const designs = useMemo(() => roomDesigns(seed,state), [seed,state])
  const previous = useRef<Residence | undefined>(undefined)
  const built = useMemo(() => compileResidence(designs, { previous:previous.current, layout:state.layout }), [designs,state.layout])
  const latest = useRef(state)
  useLayoutEffect(() => {
    previous.current = built
    latest.current = state
  }, [built,state])

  function occupied(rooms: Room[]) {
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

  function commit(next: RoomState): EditResult {
    latest.current = next
    share(next)
    return 'ok'
  }
  function send(action: RoomAction): EditResult {
    const room = action.kind==='change' && built.entries.get('room-'+action.number)?.room
    const next = editRooms(seed,latest.current,action,!!room && occupied([room]))
    return typeof next === 'string' ? next : commit(next)
  }
  function setScene(tree: SceneTree): EditResult {
    const next = replaceScene(seed,latest.current,tree)
    if (!next) return 'invalid'
    const candidate = compileResidence(roomDesigns(seed,next), { previous:built, layout:next.layout })
    const affected: Room[] = []
    for (const room of candidate.floor.rooms) {
      const old = built.entries.get(room.id)?.room
      if (!old) continue
      // 廊下の光だけが変わる場合は、廊下にいる編集者を妨げない。
      if (!same(old.position!,room.position!) || (room.id.startsWith('room-') && old.local!==room.local))
        affected.push(old,room)
    }
    return occupied(affected) ? 'occupied' : commit(next)
  }
  const editor: RoomEditor = {
    count: state.count,
    getScene: () => getScene(seed,latest.current),
    setScene,
    getRoom: number => getRoom(seed,latest.current,number),
    setRoom: tree => {
      const action = replaceRoom(tree)
      return action ? send(action) : 'invalid'
    },
    add: patch => send({ kind: 'add',patch }),
    change: (number,patch) => send({ kind: 'change',number,patch }),
  }
  useImperativeHandle(editorRef, () => editor)
  return <group ref={root}>
    {children(built.floor)}
    {controls && <RoomControls editor={editor} designs={designs} portals={built.floor.portals} />}
  </group>
}
