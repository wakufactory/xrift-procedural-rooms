import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix4, PerspectiveCamera } from 'three'
import { compileResidence } from '../src/samples/residence/layout.ts'
import { plan } from '../src/samples/residence/plan.ts'
import { roomVisibility } from '../src/runtime/visibility.ts'
import { nextBake } from '../src/runtime/schedule.ts'

const floor = compileResidence(plan(42,false).slice(0,6)).floor
const identity = new Matrix4()
function camera(x, z, yaw = 0, aspect = 1.4) {
  const cam = new PerspectiveCamera(60, aspect, 0.03, 80)
  cam.position.set(x, 1.55, z)
  cam.rotation.y = yaw * Math.PI / 180
  cam.updateMatrix()
  return cam
}
function visible(...params) {
  const view = roomVisibility(floor)
  view.update(identity, camera(...params))
  return [...view.visible].sort()
}

test('all six entrances show their own room, the hall is culled when facing inside', () => {
  for (const p of floor.portals) {
    const x = (p.min[0] + p.max[0]) / 2
    const yaw = p.sign > 0 ? 180 : 0
    assert.deepEqual(visible(x, 1.8, yaw), ['hall-1', p.to])
    assert.deepEqual(visible(x, p.min[2] + p.sign, yaw), [p.to])
    assert.deepEqual(visible(x, p.min[2], yaw), ['hall-1', p.to])
  }
})

test('the first door clips the field of view through the second, including oblique views', () => {
  assert.deepEqual(visible(-3.55, -3, 180, 3), ['hall-1', 'room-1', 'room-4'])
  assert.deepEqual(visible(-3.55, -2, -135), ['hall-1', 'room-1', 'room-4', 'room-5'])
  assert.deepEqual(visible(0, 1.8), ['hall-1'])
  assert.equal(visible(50, 50).length, floor.rooms.length)
})

test('XR uses the union of eye views under transformed origin and building', () => {
  const view = roomVisibility(floor)
  const parent = new Group()
  parent.position.set(20, 3, 12)
  parent.rotation.y = 0.4
  parent.scale.setScalar(2)
  const main = camera(0, 0)
  parent.add(main)
  parent.updateMatrixWorld()
  const world = parent.matrixWorld.clone()
  const left = camera(-0.032, 1.8, 0, 1.6)
  const right = camera(0.032, 1.8, 0, 1.6)
  view.update(world, main, [left])
  assert.deepEqual([...view.visible], ['hall-1', 'room-1'])
  view.update(world, main, [right])
  assert.deepEqual([...view.visible], ['hall-1', 'room-2'])
  view.update(world, main, [left, right])
  assert.deepEqual([...view.visible], ['hall-1', 'room-1', 'room-2'])
})

test('bake follows the current view first, then finishes the hidden rooms', () => {
  const view = roomVisibility(floor)
  const pending = floor.rooms.map(room => ({room}))
  const pick = () => nextBake(pending, view.current, view.visible, view.eye)
  view.update(identity, camera(-3.55, 2.9))
  assert.equal(pick().room.id, 'hall-1')
  pending.shift()
  assert.equal(pick().room.id, 'room-1')
  view.update(identity, camera(10.65, 5, 180))
  assert.equal(pick().room.id, 'room-6')
  pending.pop()
  assert.equal(pick().room.id, 'room-5')
  view.update(identity, camera(10.65, 5, 0))
  assert.equal(pick().room.id, 'room-3')
  while (pending.length) pending.splice(pending.indexOf(pick()), 1)
  assert.equal(pick(), undefined)
})
