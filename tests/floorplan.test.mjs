import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera } from 'three'
import { floorPlanToTree } from '../src/samples/floorplan/tree.ts'
import { compilePlanTree } from '../src/samples/floorplan/compile.ts'
import { models } from '../src/samples/models.ts'
import { findFaceOverlaps } from '../src/compile/overlaps.ts'
import { trace } from '../src/lighting/bake.ts'
import { unwrap } from '../src/lighting/atlas.ts'
import { roomVisibility } from '../src/runtime/visibility.ts'
import { spawnPose } from '../src/runtime/spawn.ts'

test('JSON → room nodes → walkable, independently baked rooms on both axes', () => {
  const floor = models.floorplan()
  assert.deepEqual(findFaceOverlaps(floor),[])
  assert.equal(floor.rooms.length,4)
  assert.equal(floor.portals.length,3)
  for (const {local} of floor.rooms) {
    assert.ok(local.space.lights.length)
    assert.ok(unwrap(local.space.faces).size <= 640)
  }
  const view = roomVisibility(floor)
  const camera = new PerspectiveCamera(45,1,0.02,60)
  for (const {min,max,axis,sign,to} of floor.portals) {
    const eye = min.map((v,i) => (v+max[i])/2)
    eye[axis] -= sign
    const step = [0,0,0]
    step[axis] = sign*2
    assert.equal(trace(floor.colliders,eye,step),1)
    for (const fraction of [0.47,0.49,0.5,0.51,0.53]) {
      const foot = eye.map((v,i) => v+step[i]*fraction)
      foot[1] = 0.05
      assert.ok(trace(floor.colliders,foot,[0,-0.1,0])<1)
    }
    camera.position.fromArray(eye)
    camera.lookAt(...eye.map((v,i) => v+step[i]))
    view.update(new Matrix4(),camera)
    assert.ok(view.visible.has(to))
    assert.ok(view.visible.size < floor.rooms.length)
  }
  // 窓には透明なコライダーがあり、ベイクの光は遮らない。
  const room = floor.rooms[1].space
  assert.ok(trace(room.colliders,[-5,1.5,-3],[-2,0,0]) < 1)
  assert.equal(trace(room.blockers,[-5,1.5,-3],[-2,0,0]),1)
})

test('old Building offsets, shared doors, unit conversion and editable local tree', () => {
  const plan = {unit:0.01,wallThickness:30,rooms:[
    {id:'a',position:[0,0],size:[500,600],doors:[{side:'east',offset:100,width:120}],
      objects:[{kind:'group',id:'g',position:[1,0,-1],children:[
        {kind:'pointLight',id:'lamp',position:[0,2,0],power:[6,6,6]}]}]},
    {id:'b',position:[500,-100],size:[500,400],doors:[{side:'west',width:120}]}
  ]}
  const scene = floorPlanToTree(plan)
  assert.deepEqual(scene.children[1].position,[5,0,-1])
  scene.position = [8,4,3]
  scene.children[0].children[0].position[0] = -1
  const floor = compilePlanTree(scene)
  assert.equal(plan.rooms[0].objects[0].position[0],1)
  assert.deepEqual(floor.rooms[0].space.lights[0].position,[7,6,2])
  assert.equal(floor.portals.length,1)
  assert.deepEqual(floor.portals[0].min,[10.5,4,1.4])
  assert.equal(trace(floor.colliders,[10,5,2],[1,0,0]),1)
  assert.ok(trace(floor.colliders,[10,5,3],[1,0,0]) < 1)
  scene.children[1].position[0]++
  assert.throws(()=>compilePlanTree(scene),/adjacent/)
})

test('invalid dimensions, intersections, door mismatches and invalid objects fail before rendering', () => {
  const a = {id:'a',position:[0,0],size:[5,5]}
  const b = {id:'b',position:[0,5],size:[5,5]}
  const door = {side:'south',width:2}
  const build = (...rooms) => compilePlanTree(floorPlanToTree({rooms}))
  assert.throws(()=>build(a,a),/id/)
  assert.throws(()=>build({...a,size:[0,4]}),/size/)
  assert.throws(()=>build({...a,objects:[{}]}),/objects/)
  assert.throws(()=>build(a,{...b,position:[0,4]}),/Overlapping rooms/)
  assert.throws(()=>build({...a,doors:[door]}),/adjacent/)
  assert.throws(()=>build({...a,doors:[{...door,width:5}]},b),/outside wall/)
  assert.throws(()=>build({...a,doors:[door]},{...b,doors:[{side:'north',width:1}]}),/Overlapping openings/)
})

test('an east-facing room link starts inside the hall facing the opening', () => {
  const floor = models.floorplan()
  const {position,yaw} = spawnPose(floor,3)
  assert.equal(yaw,270)
  assert.equal(position[2],1.8)
  assert.ok(position[0] < 6 && position[0] > -6)
  assert.equal(trace(floor.colliders,[position[0],1.6,position[2]],[4,0,0]),1)
})

test('the origin of a dining set, child, pendant and box uses the same XYZ frame at any depth', () => {
  for (const depth of [4,7,10]) {
    const tree = floorPlanToTree({rooms:[{id:'study',position:[8,-3],size:[7,depth],objects:[
      {id:'table',kind:'furniture',item:'dining',position:[1,0,0.5],fabric:'#113355',children:[
        {id:'light',kind:'pointLight',position:[-0.25,1.5,0.25],power:[2,3,4]},
      ]},
      {id:'above',kind:'lighting',lamp:'pendant',position:[1,0,0.5]},
      {id:'cabinet',kind:'box',position:[-2,0,-1],size:[1,2,0.5],color:'#333333'},
    ]}]})
    const {rooms:[room]} = compilePlanTree(tree)
    const {lights,colliders} = room.local.space
    assert.deepEqual(lights[0].position,[0.75,1.5,0.75])
    assert.deepEqual(room.space.lights[0].position,[8.75,1.5,-2.25])
    const top = colliders.find(c=>Math.abs(c.max[1]-0.78)<1e-6)
    for (const axis of [0,2]) {
      assert.equal(lights[1].position[axis],[1,0,0.5][axis])
      assert.ok(Math.abs((top.min[axis]+top.max[axis])/2-lights[1].position[axis])<1e-6)
    }
    assert.deepEqual(colliders.at(-1),{min:[-2.5,0,-1.25],max:[-1.5,2,-0.75]})
  }
})

test('moving a light preset translates its geometry, spot sources and targets together', () => {
  const tree = floorPlanToTree({rooms:[{id:'study',position:[0,0],size:[8,6],objects:[
    {id:'rail',kind:'lighting',lamp:'track'},
  ]}]})
  const build = () => compilePlanTree(tree).rooms[0].local.space
  const before = build()
  const delta = [0.6,-0.3,-0.4]
  tree.children[0].children[0].position = delta
  const after = build()
  function moved(a,b) {
    assert.ok(delta.every((v,i)=>Math.abs(b[i]-a[i]-v)<1e-6))
  }
  for (const [i,light] of after.lights.entries()) {
    moved(before.lights[i].position,light.position)
    moved(before.lights[i].target,light.target)
  }
  moved(before.faces.at(-1).min,after.faces.at(-1).min)
  tree.children[0].children[0].position = [2,0,0]
  assert.throws(build,/outside room/)
})
