import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type ReactNode, type Ref } from 'react'
import { transparentWindows } from '../../config.ts'
import { useOccupied } from '../../runtime/useOccupied.ts'
import { useInstanceState } from '@xrift/world-components'
import { type Group } from 'three'
import { same } from '../../compile/scene.ts'
import type { SceneTree } from './scene.ts'
import type { Floor, Room } from '../../compile/rooms.ts'
import { compileResidence, type Residence } from './layout.ts'
import { editRooms, getRoom, replaceRoom, getScene, replaceScene, initialState, roomDesigns, validState,
  type EditResult, type RoomAction, type RoomEditor, type RoomState } from './edits.ts'
import { RoomControls } from './RoomControls.tsx'

export function LiveResidence({ seed, count, controls, editorRef, configureScene, children }: {
  seed: number, count?: number, controls?: boolean, editorRef?: Ref<RoomEditor>,
  configureScene?: (scene: SceneTree) => void,
  children: (floor: Floor) => ReactNode
}) {
  const root = useRef<Group>(null)
  const occupied = useOccupied(root)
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
  // residence は外に出られないため、窓越しの地面だけを全階共通の1枚で描く。
  const lawn = useMemo(()=>{
    const rooms = built.floor.rooms
    if (!transparentWindows || !rooms.some(r=>r.local?.space.sun)) return null
    const min = (i:number)=>Math.min(...rooms.map(r=>r.bounds.min[i]))
    const max = (i:number)=>Math.max(...rooms.map(r=>r.bounds.max[i]))
    return <mesh position={[(min(0)+max(0))/2,min(1)-0.21,(min(2)+max(2))/2]} rotation-x={-Math.PI/2}>
      <planeGeometry args={[max(0)-min(0)+200,max(2)-min(2)+200]} />
      <meshBasicMaterial color="#8caa78" toneMapped={false} />
    </mesh>
  },[built.floor])
  return <group ref={root}>
    {lawn}
    {children(built.floor)}
    {controls && <RoomControls editor={editor} designs={designs} portals={built.floor.portals} />}
  </group>
}
