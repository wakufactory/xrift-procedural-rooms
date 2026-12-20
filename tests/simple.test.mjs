import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera } from 'three'
import { models, selectModel } from '../src/samples/models.ts'
import { spawnPose } from '../src/runtime/spawn.ts'
import { roomVisibility } from '../src/runtime/visibility.ts'
import { trace } from '../src/lighting/bake.ts'
import { unwrap } from '../src/lighting/atlas.ts'

const floor = models[selectModel('simple')](42)
const [hall, lounge, dining] = floor.rooms

test('simple uses one short corridor and two fixed, independently lit rooms', () => {
  assert.equal(selectModel(null),'residence')
  assert.deepEqual(floor,models.simple(123))
  assert.deepEqual(floor.rooms.map(r=>r.id),['hall-1','room-1','room-2'])
  assert.deepEqual(floor.scene.children.map(n=>n.id),floor.rooms.map(r=>r.id))
  assert.equal(hall.bounds.max[0]-hall.bounds.min[0],6.9)
  assert.equal(spawnPose(floor).position[0],-2.45)
  assert.deepEqual(hall.local.space.signs.map(s=>s.text),['01','02'])
  assert.ok(lounge.local.space.sun)
  assert.equal(dining.local.space.lights[0].kind,'point')
  for (const {local} of floor.rooms) assert.ok(unwrap(local.space.faces).size<=640)
})

test('both doors are walkable from the hall, with only the facing room visible', () => {
  const camera = new PerspectiveCamera(60,1.45,0.03,80)
  const view = roomVisibility(floor)
  assert.equal(floor.portals.length,2)
  assert.deepEqual(floor.portals.map(p=>p.sign),[-1,1])
  for (const [i,p] of floor.portals.entries()) {
    assert.equal(p.from,hall.id)
    const {position:[x,,z],yaw} = spawnPose(floor,i+1)
    camera.position.set(x,1.6,z)
    camera.rotation.y = yaw*Math.PI/180
    view.update(new Matrix4(),camera)
    assert.deepEqual([...view.visible].sort(),[hall.id,p.to])
    for (const dx of [-0.4,0,0.4]) {
      assert.equal(trace(floor.colliders,[x+dx,1.5,z],[0,0,5*p.sign]),1)
      for (let d=0;d<5;d+=0.05)
        assert.ok(trace(floor.colliders,[x+dx,0.1,z+d*p.sign],[0,-0.2,0])<1)
    }
    assert.ok(trace(floor.colliders,[x+2.5,1.5,z],[0,0,5*p.sign])<1)
    camera.position.z = p.min[2]+p.sign
    view.update(new Matrix4(),camera)
    assert.deepEqual([...view.visible],[p.to])
  }
})
