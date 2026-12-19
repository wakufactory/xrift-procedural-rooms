import { useEffect, useMemo, useState, type Ref } from 'react'
import { SpawnPoint, useInstanceState } from '@xrift/world-components'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { models, type Model } from './samples/models.ts'
import { Building, type BakeMode } from './render/Building.tsx'
import { LiveResidence } from './samples/residence/LiveResidence.tsx'
import type { RoomEditor } from './samples/residence/edits.ts'
import type { Floor } from './compile/rooms.ts'
import type { Vec } from './compile/space.ts'

export interface WorldProps {
  model?: Model
  seed?: number
  position?: Vec
  scale?: number
  bakeMode?: BakeMode
  culling?: boolean
  debugRooms?: boolean
  startRoom?: number
  initialRooms?: number
  editable?: boolean
  editorRef?: Ref<RoomEditor>
}

export function World({
  initialRooms, editable, editorRef,
  model = 'residence', seed, position = [0, 0, 0], scale = 1, bakeMode = 'gpu', culling = true, debugRooms = false, startRoom = 1,
}: WorldProps) {
  const [shared, share] = useInstanceState<number | null>('residence-seed-v1', null)
  const [candidate] = useState(() => Math.floor(Math.random() * 4294967296))
  const chosen = model === 'gallery' ? 0 : (seed ?? shared ?? candidate) >>> 0
  useEffect(() => {
    if (model !== 'gallery' && seed === undefined && shared === null) share(candidate)
  }, [model, seed, shared, share, candidate])
  const live = model === 'residence' && !!(editable || editorRef || initialRooms !== undefined)
  const fixed = useMemo(() => live ? null : models[model](chosen), [model, chosen, live])
  useEffect(() => {
    console.info('[Light Studies] model', model, 'seed', chosen)
  }, [model, chosen])
  const renderFloor = (floor: Floor) => <FloorScene floor={floor} bakeMode={bakeMode}
    culling={culling} debugRooms={debugRooms} startRoom={startRoom} />
  return <group position={position} scale={scale}>
    <color attach="background" args={['#e3f5ff']} />
    <hemisphereLight args={['#fff7ed', '#cec1ad', 1.7]} />
    {fixed ? renderFloor(fixed) :
      <LiveResidence key={chosen} seed={chosen} count={initialRooms} controls={editable} editorRef={editorRef}>
        {renderFloor}
      </LiveResidence>}
  </group>
}

function FloorScene({ floor, bakeMode, culling, debugRooms, startRoom }: {
  floor: Floor, bakeMode: BakeMode, culling: boolean, debugRooms: boolean, startRoom: number
}) {
  const door = floor.portals.find(p => p.to === 'room-' + startRoom) ?? floor.portals[0]
  const start: Vec = [(door.min[0] + door.max[0]) / 2, 0.03, door.min[2] - door.sign * 3.1]
  // 座標と寸法が変わらない箱は追加や配列の並び替えでも同じRapierハンドルを保つ。
  const colliders = useMemo(() => {
    const counts = new Map<string,number>()
    return floor.colliders.map(({ min,max }) => {
      const key = min.join(',') + '/' + max.join(',')
      const n = counts.get(key) ?? 0
      counts.set(key,n+1)
      return <CuboidCollider key={key+'/'+n}
        position={min.map((x, j) => (x + max[j]) / 2) as Vec}
        args={min.map((x, j) => (max[j] - x) / 2) as Vec} />
    })
  },[floor])
  return <>
    <Building floor={floor} mode={bakeMode} culling={culling} debug={debugRooms} />
    <RigidBody type="fixed" colliders={false} friction={0} restitution={0}>
      {colliders}
    </RigidBody>
    <SpawnPoint position={start} yaw={door.sign > 0 ? 180 : 0} />
  </>
}
