import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera } from 'three'
import { views } from '../editor/views.ts'
import { models, selectModel } from '../src/samples/models.ts'
import { readPlan } from '../src/samples/floorplan/sample.ts'
import { compileWorldTree } from '../src/samples/floorplan/compile.ts'
import { scenePositions } from '../src/compile/scene.ts'
import { findFaceOverlaps } from '../src/compile/overlaps.ts'
import { roomVisibility } from '../src/runtime/visibility.ts'
import { trace } from '../src/lighting/bake.ts'
import { spawnPose } from '../src/runtime/spawn.ts'

const floor = models.floorplan()
const loft = 'main/2F/loft'
test('world > building > floor > room, independent references',()=>{
  assert.deepEqual(Object.keys(models).sort(),['floorplan','live-floorplan','residence'])
  assert.ok(['residence','floorplan'].includes(selectModel('unknown')))
  const tree = readPlan()
  const [main,annex] = tree.children
  assert.deepEqual([tree.kind,main.kind,main.children[0].kind,main.children[0].children[0].kind],
    ['world','building','floor','room'])
  main.children[0].children[0].children[0].lamp='changed'
  assert.equal(annex.children[0].children[0].children[0].lamp,'cascade')
  const positions = scenePositions(floor.scene)
  assert.equal(positions.size,10)
  assert.equal(floor.portals.length,10)
  for (const r of floor.rooms) assert.deepEqual(positions.get(r.id),r.position)
  assert.deepEqual(positions.get('annex/1F/room-1'),[35,0,1])
  assert.deepEqual(findFaceOverlaps(floor),[])
})
test('rotated annex doorway, ground and spawn agree in world space',()=>{
  const p = floor.portals.find(p=>p.from==='annex/1F/hall'&&p.to==='outside')
  assert.deepEqual([p.axis,p.sign,p.min[0]],[0,-1,28.4])
  assert.equal(trace(floor.colliders,[27.9,1.5,4],[1,0,0]),1)
  assert.ok(trace(floor.colliders,[27.9,1.5,6],[1,0,0])<1)
  for (const x of [15,28.35,28.45]) assert.ok(trace(floor.colliders,[x,0.15,4],[0,-0.3,0])<1)
  const tree = readPlan()
  tree.children.shift()
  assert.deepEqual(spawnPose(compileWorldTree(tree)),{position:[30.2,0.03,-1],yaw:180})
  assert.deepEqual(spawnPose(floor,undefined,1),{position:[-3,0.03,2.69],yaw:90})
  assert.equal(spawnPose(floor,1).position[0],-3)
})
test('one L-shaped bake zone, open seam and missing corner excluded from occupancy',()=>{
  const room = floor.rooms.find(r=>r.id===loft)
  assert.equal(room.areas.length,2)
  const tiles = room.space.faces.filter(f=>f.finish==='stone' && f.min[1]===3.55)
  assert.ok(tiles.some(f=>f.min[2]<-3 && f.max[2]>1 && f.min[0]<-3 && f.max[0]>-3))
  assert.equal(trace(room.space.blockers,[-3,5,-1],[0,0,2]),1)
  assert.equal(trace(floor.colliders,[-3,5,-1],[0,0,2]),1)
  const view = roomVisibility(floor)
  const cam = new PerspectiveCamera(70,1.5,0.03,100)
  for (const [x,z,expected] of [[-3,-3,true],[3,1.8,true],[3,-3,false]]) {
    cam.position.set(x,5.15,z)
    view.update(new Matrix4(),cam)
    assert.equal(view.current.has(loft),expected)
  }
  const slabs = floor.colliders.filter(({min:a,max:b})=>a[0]<-2&&b[0]>-2&&a[2]<-3&&b[2]>-3&&Math.abs(b[1]-3.55)<1e-6)
  assert.equal(slabs.length,1)
})
test('stairs join each level with an unobstructed opening',()=>{
  const portals = floor.portals.filter(p=>p.from==='main/stairs-1')
  assert.deepEqual(portals.map(p=>p.to),['main/1F/hall',loft])
  for (const p of portals) {
    const z=(p.min[2]+p.max[2])/2
    assert.equal(trace(floor.colliders,[-6.6,p.min[1]+1.5,z],[1.2,0,0]),1)
  }
})
test('bad references, intersections, disconnected areas and openings on seams fail',()=>{
  assert.throws(()=>readPlan({buildings:[{id:'a',position:[0,0,0],plan:'unknown'}]}),/unknown plan/)
  const invalid = (edit,error)=>{
    const tree = readPlan(), [main,annex]=tree.children, upper=main.children[1]
    edit(upper.children[0],upper,annex,main,tree)
    assert.throws(()=>compileWorldTree(tree),error)
  }
  invalid((r,f,a)=>a.position=[0,0,0],/Overlapping buildings/)
  invalid((r,f)=>f.position[1]=3.45,/Overlapping rooms/)
  invalid((r,f,a,b)=>b.stairs[0].to='missing',/Invalid stair levels/)
  invalid(r=>r.areas[1].position[1]--,/Disconnected areas/)
  invalid(r=>r.areas[1].position[1]++,/overlapping areas/)
  invalid(r=>r.openings[0].side='south',/Opening outside wall/)
  invalid(r=>r.children[0].position=[5,0,-3],/Object outside room/)
  invalid((r,f,a,b,t)=>t.ground={size:[20,20]},/outside ground/)
})

test('editor overlays and per-level views use the right stair doors and world orientation',()=>{
  const [all,first,second,annex]=views(readPlan(),floor)
  assert.deepEqual([all,first,second,annex].map(l=>l.rooms.length),[9,5,2,4])
  assert.deepEqual(second.portals.map(p=>p.to),[loft])
  assert.deepEqual(annex.rooms[0].position,[30.2,0,4])
  assert.equal(annex.spawn,null)
  assert.deepEqual(first.spawn,spawnPose(floor).position)
  const residence=models.residence(42)
  assert.equal(residence.scene.children[0].kind,'building')
  assert.deepEqual(residence.scene.children[0].children.map(n=>n.kind),['floor','floor'])
})

test('embedded floor and building plans support offsets and different instances',()=>{
  const data = {
    ground:{size:[60,60]}, plans:{'house.json':{floors:[{id:'F',position:[2,0,1],plan:{
      rooms:[{id:'space',position:[0,0],size:[6,5]}]
    }}]}},
    buildings:[{id:'east',position:[10,0,0],rotation:90,plan:'house.json'},
               {id:'west',position:[-10,0,0],plan:'house.json'}]
  }
  const tree = readPlan(data)
  const built = compileWorldTree(tree)
  assert.deepEqual(built.rooms.map(r=>r.position),[[11,0,-2],[-8,0,1]])
  assert.deepEqual(findFaceOverlaps(built),[])
  data.buildings[0].rotation=45
  assert.throws(()=>readPlan(data),/rotation/)
})
