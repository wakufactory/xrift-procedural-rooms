import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Builder } from '../src/compile/space.ts'
import { findFaceOverlaps } from '../src/compile/overlaps.ts'
import { models } from '../src/samples/models.ts'
import { compileResidence } from '../src/samples/residence/layout.ts'
import { initialState, maxRooms, roomDesigns } from '../src/samples/residence/edits.ts'

test('detect the former 10cm hall/stair overlap using the rendered side of thick walls', () => {
  const a = new Builder(), b = new Builder()
  a.block([33,0,-0.2],[35.5,3.6,0],'white',{sides:[3]})
  b.block([35.4,0,-0.15],[45,12,0],'white',{sides:[3]})
  const floor = {rooms:[{id:'hall-2',space:a.space},{id:'stairs-1',space:b.space}]}
  assert.deepEqual(findFaceOverlaps(floor),[{
    a:'hall-2#0',b:'stairs-1#0',normal:3,min:[35.4,0,0],max:[35.5,3.6,0],separation:0,
  }])
})

test('ignore shared edges, reversed normals, curved surfaces and identical unlit signs', () => {
  const b = new Builder()
  b.face([0,0,0],[1,2,1],-1,'blue')
  b.face([0,0,1],[1,2,2],-1,'blue')
  b.face([0,2,0],[1,4,1],-1,'blue')
  b.face([-1,0,0],[0,2,1],1,'red')
  b.face([0.002,0,0],[1,2,1],-1,'red')
  b.sphere([1,1,1],1,'red')
  b.face([0,0,4],[1,1,4],3,'yellow','unlit')
  b.face([0,0,4],[1,1,4],3,'yellow','unlit')
  const floor = {rooms:[{id:'room',space:b.space}]}
  assert.deepEqual(findFaceOverlaps(floor),[])
  b.face([0.00005,0,0],[2,2,1],-1,'blue')
  b.face([0,0,4],[1,1,4],3,'red','unlit')
  assert.deepEqual(findFaceOverlaps(floor).map(h=>h.separation),[0.00005,0,0])
})

test('all presets keep same-facing rectangular surfaces disjoint', () => {
  for (const [name,build] of Object.entries(models)) {
    for (let seed=0; seed<65; seed++) {
      assert.deepEqual(findFaceOverlaps(build(seed)),[],name+' seed '+seed)
    }
  }
})

test('both sides of every stair join meet exactly as sealed slots become rooms', () => {
  let previous
  for (let count=1; count<=maxRooms; count++) {
    const built = compileResidence(roomDesigns(42,initialState(count)),true,previous)
    previous = built
    const {floor,entries} = built
    assert.deepEqual(findFaceOverlaps(floor),[],count+' rooms')
    for (const p of floor.portals) {
      const up = p.to.startsWith('stairs-')
      if (!up && !p.from.startsWith('stairs-')) continue
      const hall = entries.get(up ? p.from : p.to).room
      const stairs = entries.get(up ? p.to : p.from).room
      const side = up ? p.sign : -p.sign
      const x = p.min[0]
      for (const normal of [3,-3]) {
        const atSeam = (r,end) => r.space.faces.some(f => f.normal === normal &&
          f.finish === 'plaster' && Math.abs((end ? f.max : f.min)[0]-x)<1e-7 &&
          f.min[1]<=p.min[1]+1e-7 && f.max[1]>=p.max[1]-1e-7)
        assert.ok(atSeam(hall,side>0),hall.id+' wall '+normal)
        assert.ok(atSeam(stairs,side<0),stairs.id+' wall '+normal)
      }
    }
  }
})
