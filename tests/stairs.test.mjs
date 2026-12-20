import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera } from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { compileResidence, residence } from '../src/samples/residence/layout.ts'
import { initialState, roomDesigns, inRoom } from '../src/samples/residence/edits.ts'
import { storeyHeight } from '../src/samples/residence/stairs.ts'
import { roomVisibility } from '../src/runtime/visibility.ts'
import { nextBake } from '../src/runtime/schedule.ts'
import { spawnPose } from '../src/runtime/spawn.ts'
import { trace } from '../src/lighting/bake.ts'

const designs = roomDesigns(42,initialState(48))
const built = compileResidence(designs)
const {floor} = built
const doors = floor.portals.filter(p => p.axis === 2)
const camera = new PerspectiveCamera(70,1.5,0.03,80)
const view = roomVisibility(floor)
function look(x,y,z,angle) {
  camera.position.set(x,y,z)
  camera.rotation.y = angle
  view.update(new Matrix4(),camera)
}

test('two storeys by default, all four floors have independent rooms, lightmaps, doors and occupancy', () => {
  assert.equal(residence(42).rooms.length,29)
  assert.equal(floor.rooms.length,59)
  assert.equal(floor.ramps.length,6)
  // 吹き抜け室の上に立っている人は、その下の部屋の編集を妨げない。
  assert.equal(inRoom(built.entries.get('room-3').room,{x:10.65,y:storeyHeight,z:-2}),false)
  for (const n of [1,2,3]) {
    const pose = spawnPose(floor,undefined,n)
    assert.equal(pose.yaw,n===2 ? 90 : 270)
    assert.equal(pose.position[1],(n-1)*storeyHeight+0.03)
  }
  for (const door of doors) {
    const n = Number(door.to.slice(5)), y = Math.floor((n-1)/12)*storeyHeight
    const room = built.entries.get(door.to).room
    const [x,,z] = spawnPose(floor,n).position
    assert.equal(room.bounds.min[1],y)
    assert.equal(door.min[1],y)
    assert.ok(Math.abs(room.bounds.max[1]-y-designs[n-1].height)<1e-7)
    assert.ok(trace(floor.colliders,[x,y+0.1,z],[0,-0.2,0])<1)
    const inside = {x,y:y+1.5,z:door.min[2]+door.sign*0.7}
    const stacked = floor.rooms.filter(r => r.id.startsWith('room-') && inRoom(r,inside))
    assert.deepEqual(stacked.map(r=>r.id),[door.to])
    look(x,y+1.5,1.8,door.sign < 0 ? 0 : Math.PI)
    assert.deepEqual([...view.visible].sort(),[door.from,door.to])
    for (const f of room.space.faces) {
      if (!f.surface) continue
      const s = f.surface, p = s.origin ?? s.center ?? s.base
      assert.ok(p[1]>=f.min[1]-1e-7 && p[1]<=f.max[1]+1e-7)
    }
    for (const l of room.space.lights) if (l.target) assert.ok(l.target[1]>=y)
  }
  const candidates = [1,19].map(i=>built.entries.get('room-'+i))
  assert.equal(nextBake(candidates,new Set(),new Set(),{x:-3.55,y:10,z:-2}).room.id,'room-19')
})

test('rebuilding or editing an upstairs room never lifts shared data twice', () => {
  const again = compileResidence(designs, { previous:built })
  for (const room of again.floor.rooms) assert.equal(built.entries.get(room.id).room,room)
  const state = {...initialState(48), edits:{14:{type:'tall',lamp:'daylight'}}}
  const edited = compileResidence(roomDesigns(42,state), { previous:again })
  assert.equal(edited.entries.get('room-8').room,built.entries.get('room-8').room)
  assert.equal(edited.entries.get('stairs-1').room,built.entries.get('stairs-1').room)
  // 廊下が再利用したベイク用遮蔽箱はAO範囲の外側まで伸びていてよい。
  const fresh = compileResidence(roomDesigns(42,state))
  assert.deepEqual(edited.floor.colliders,fresh.floor.colliders)
  assert.deepEqual(edited.floor.portals,fresh.floor.portals)
  for (const r of edited.floor.rooms) {
    const expected = fresh.entries.get(r.id).room
    assert.deepEqual(r.space.lights,expected.space.lights)
    if (r.id.startsWith('room-')) assert.deepEqual(r,expected)
  }
})

test('only corridors on the connected floor are visible through each stair entrance', () => {
  for (const p of floor.portals.filter(p=>p.from.startsWith('stairs') || p.to.startsWith('stairs'))) {
    const z = (p.min[2]+p.max[2])/2
    for (const dir of [1,-1]) {
      const sign = dir*p.sign
      look(p.min[0]-0.45*sign,p.min[1]+1.5,z,-sign*Math.PI/2)
      assert.deepEqual([...view.current],[dir===1?p.from:p.to])
      assert.ok(view.visible.has(p.from) && view.visible.has(p.to))
      for (const id of view.visible) {
        if (id.startsWith('hall-')) assert.equal(built.entries.get(id).room.bounds.min[1],p.min[1])
      }
    }
  }
})

test('XRift-size Rapier capsule walks all three switchbacks up and down without jumping', async () => {
  await RAPIER.init()
  const world = new RAPIER.World({x:0,y:-9.81,z:0})
  try {
    const building = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    for (const {min,max} of floor.colliders) {
      const box = RAPIER.ColliderDesc.cuboid(...max.map((v,i)=>(v-min[i])/2))
        .setTranslation(...max.map((v,i)=>(v+min[i])/2))
      world.createCollider(box,building)
    }
    for (const {position,angle,halfExtents} of floor.ramps) {
      const ramp = RAPIER.ColliderDesc.cuboid(...halfExtents).setTranslation(...position)
        .setRotation({x:0,y:0,z:Math.sin(angle/2),w:Math.cos(angle/2)})
      world.createCollider(ramp,building)
    }
    const player = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations().setLinearDamping(0.2))
    world.createCollider(RAPIER.ColliderDesc.capsule(0.4,0.4).setFriction(0),player)
    for (const p of floor.portals.filter(p=>p.to.startsWith('stairs'))) {
      const {sign,min:[x,y]} = p
      const turn = x+sign*12, hall = x-sign*1.4
      player.setTranslation({x:hall,y:y+0.81,z:0.85},true)
      player.setLinvel({x:0,y:0,z:0},true)
      function walk(tx,tz,targetY) {
        for (let i=0;i<360;i++) {
          const pos = player.translation()
          const dx = tx-pos.x, dz = tz-pos.z
          const speed = Math.min(5/Math.hypot(dx,dz),20)
          player.setLinvel({x:dx*speed,y:player.linvel().y,z:dz*speed},true)
          world.step()
          if (Math.hypot(dx,dz)<0.01 && Math.abs(pos.y-targetY-0.8)<0.04) return
        }
        assert.fail(JSON.stringify({tx,tz,targetY,actual:player.translation()}))
      }
      const mid = y+storeyHeight/2
      walk(turn,0.85,mid)
      walk(turn,2.75,mid)
      walk(hall,2.75,y+storeyHeight)
      walk(turn,2.75,mid)
      walk(turn,0.85,mid)
      walk(hall,0.85,y)
    }
  } finally {
    world.free()
  }
})
