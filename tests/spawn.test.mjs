import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MathUtils, Vector3 } from 'three'
import { spawnPose } from '../src/runtime/spawn.ts'
import { models } from '../src/samples/models.ts'
import { compileResidence } from '../src/samples/residence/layout.ts'
import { plan } from '../src/samples/residence/plan.ts'
import { trace } from '../src/lighting/bake.ts'

test('every model starts near the end wall facing down the corridor', () => {
  const floors = Object.values(models).map(model => model(42))
  floors.push(compileResidence(plan(42).slice(0,1)).floor)
  for (const floor of floors) {
    const pose = spawnPose(floor)
    assert.deepEqual(spawnPose(floor,99),pose)
    const {position:[x,y,z], yaw} = pose
    const hall = floor.rooms[0].bounds
    assert.equal(x,hall.min[0]+1)
    assert.ok(Math.abs(z-1.8) < 1e-6)
    assert.ok(trace(floor.colliders,[x,y,z],[0,-0.1,0]) < 1)
    const ahead = new Vector3(0,0,-1).applyAxisAngle(new Vector3(0,1,0),MathUtils.degToRad(yaw))
    assert.ok(ahead.x > 0.999)
    const distance = hall.max[0]-x
    assert.equal(trace(floor.colliders,[x,1.6,z],ahead.multiplyScalar(Math.min(18,distance-0.4)).toArray()),1)
  }
})

test('explicit room links still face the selected entrance on either side', () => {
  const floor = models.residence(42)
  for (const door of floor.portals.filter(p => p.axis === 2)) {
    const {position:[x,y,z], yaw} = spawnPose(floor,Number(door.to.slice(5)))
    assert.equal(y,door.min[1]+0.03)
    assert.equal(x,(door.min[0]+door.max[0])/2)
    assert.ok(Math.abs((door.min[2]-z)*door.sign-3.1) < 1e-6)
    assert.equal(yaw,door.sign > 0 ? 180 : 0)
  }
})
