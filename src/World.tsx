import { useEffect, useMemo, type Ref } from 'react'
import { SpawnPoint } from '@xrift/world-components'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { spawnPose } from './runtime/spawn.ts'
import { instanceSeed } from './runtime/seed.ts'
import { worldConfig } from './config.ts'
import { compilePlanTree } from './samples/floorplan/compile.ts'
import type { WorldTree } from './samples/floorplan/world.ts'
import type { PlanTree } from './samples/floorplan/tree.ts'
import { models, type Model } from './samples/models.ts'
import { Building, type BakeMode } from './render/Building.tsx'
import { LiveFloorplan } from './samples/live-floorplan/LiveFloorplan.tsx'
import { LiveResidence } from './samples/residence/LiveResidence.tsx'
import type { SceneTree } from './samples/residence/scene.ts'
import type { RoomEditor } from './samples/residence/edits.ts'
import { colliderPose, type Floor } from './compile/rooms.ts'
import type { Vec } from './compile/space.ts'

export interface WorldProps {
  model?: Model
  planTree?: PlanTree | WorldTree
  seed?: number
  position?: Vec
  scale?: number
  bakeMode?: BakeMode
  culling?: boolean
  debugRooms?: boolean
  startRoom?: number
  startStair?: number
  initialRooms?: number
  editable?: boolean
  editorRef?: Ref<RoomEditor>
  configureScene?: (scene: SceneTree) => void
}

export function World({
  planTree, initialRooms, editable = true, editorRef, configureScene,
  model = planTree ? 'floorplan' : worldConfig.model, seed, position = [0, 0, 0], scale = 1,
  bakeMode = worldConfig.bakeMode, culling = worldConfig.culling, debugRooms = false, startRoom, startStair,
}: WorldProps) {
  const chosen = model === 'residence' ? (seed ?? instanceSeed(window.location.pathname)) >>> 0 : 0
  const fixed = useMemo(() => {
    if (model !== 'floorplan') return null
    return planTree ? compilePlanTree(planTree) : models.floorplan()
  }, [model, planTree])
  useEffect(() => {
    console.info('[Light Studies] model', model, 'seed', chosen)
  }, [model, chosen])
  const renderFloor = (floor: Floor) => <FloorScene floor={floor} bakeMode={bakeMode}
    culling={culling} debugRooms={debugRooms} startRoom={startRoom} startStair={startStair} />
  return <group position={position} scale={scale}>
    <color attach="background" args={['#e3f5ff']} />
    <hemisphereLight args={['#fff7ed', '#cec1ad', 1.7]} />
    {fixed ? renderFloor(fixed) : model === 'live-floorplan' ?
      <LiveFloorplan count={initialRooms} controls={editable}>{renderFloor}</LiveFloorplan> :
      <LiveResidence key={chosen} seed={chosen} count={initialRooms} controls={editable} editorRef={editorRef} configureScene={configureScene}>
        {renderFloor}
      </LiveResidence>}
  </group>
}

function FloorScene({ floor, bakeMode, culling, debugRooms, startRoom, startStair }: {
  floor: Floor, bakeMode: BakeMode, culling: boolean, debugRooms: boolean, startRoom?: number, startStair?: number
}) {
  const { position, yaw } = spawnPose(floor, startRoom, startStair)
  // 座標と寸法が変わらない箱は追加や配列の並び替えでも同じRapierハンドルを保つ。
  const colliders = useMemo(() => {
    const counts = new Map<string,number>()
    return floor.colliders.map(({ min,max }) => {
      const key = min.join(',') + '/' + max.join(',')
      const n = counts.get(key) ?? 0
      counts.set(key,n+1)
      const {position,halfExtents} = colliderPose({min,max})
      return <CuboidCollider key={key+'/'+n} position={position} args={halfExtents} />
    })
  },[floor])
  return <>
    <Building floor={floor} mode={bakeMode} culling={culling} debug={debugRooms} />
    <RigidBody type="fixed" colliders={false} friction={0} restitution={0}>
      {colliders}
      {floor.ramps?.map(({position,halfExtents,angle,yaw=0}) =>
        <CuboidCollider key={'ramp-'+position.join(',')} position={position}
          rotation={[0,yaw,angle]} args={halfExtents} />)}
    </RigidBody>
    <SpawnPoint position={position} yaw={yaw} />
  </>
}
