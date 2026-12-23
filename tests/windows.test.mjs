import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera } from 'three'
import { models } from '../src/samples/models.ts'
import { floorPlanToTree } from '../src/samples/floorplan/tree.ts'
import { compilePlanTree } from '../src/samples/floorplan/compile.ts'
import { compileLivePlan,initialPlanState,editPlan,validPlanState } from '../src/samples/live-floorplan/plan.ts'
import { roomVisibility } from '../src/runtime/visibility.ts'
import { trace } from '../src/lighting/bake.ts'
import { unwrap } from '../src/lighting/atlas.ts'
import { geometry } from '../src/render/geometry.ts'

function visible(floor,position,target,fov=45) {
  const view=roomVisibility(floor)
  const cam=new PerspectiveCamera(fov,1,0.03,80)
  cam.position.fromArray(position)
  cam.lookAt(...target)
  view.update(new Matrix4(),cam)
  return [...view.visible].sort()
}

test('window sightlines work both ways on every side, without walkable portals or new shadows',()=>{
  for (const [side,x,z] of [['west',-1,0],['east',1,0],['north',0,-1],['south',0,1]]) {
    const floor=compilePlanTree(floorPlanToTree({rooms:[{id:'study',size:[6,6],position:[0,0],
      windows:[{side,width:2,bottom:0.7,height:1.6}]}]}))
    const inside=[x*2,1.5,z*2],outside=[x*5,1.5,z*5]
    assert.equal(floor.portals.length,0)
    assert.equal(floor.exterior.windows.length,1)
    assert.deepEqual(visible(floor,inside,outside),['outside','study'])
    assert.deepEqual(visible(floor,outside,inside),['outside','study'])
    assert.deepEqual(visible(floor,inside,[0,1.5,0]),['study'])
    assert.deepEqual(visible(floor,outside,[x*7,1.5,z*7]),['outside'])
    assert.deepEqual(visible(floor,[5*x,5,5*z],[2*x,5,2*z],30),['outside'])
    const room=floor.rooms[0].space
    assert.ok(trace(floor.colliders,inside,[x*3,0,z*3])<1)
    assert.equal(trace(room.blockers,inside,[x*3,0,z*3]),1)
    assert.deepEqual(room.lights.map(l=>[l.kind,l.power]),[['window',[3,4,5]]])
    assert.ok(!room.faces.some(f=>f.color==='#e5f4ff'))
    const glass=floor.exterior.space.faces.filter(f=>f.finish==='glass')
    assert.equal(glass.length,1)
    assert.equal(unwrap(glass).charts.length,0)
    assert.equal(geometry(glass,new Map(),1).index.count,6)
  }
})

test('aligned windows show the facing building but clip rooms outside the first window',()=>{
  const window=(side)=>({side,width:1,height:1.5,bottom:0.8})
  const floor=compilePlanTree(floorPlanToTree({rooms:[
    {id:'here',position:[0,0],size:[6,6],windows:[window('east')]},
    {id:'there',position:[10,0],size:[6,6],windows:[window('west')]},
    {id:'other',position:[10,7],size:[6,6],windows:[window('west')]}
  ]}))
  assert.deepEqual(visible(floor,[0,1.5,0],[10,1.5,0],110),['here','outside','there'])
})
test('rotated annex, upper floors and added rooms have matching glass and sight openings',()=>{
  const floor=models.floorplan()
  assert.equal(floor.exterior.windows.length,6)
  assert.equal(floor.exterior.space.faces.filter(f=>f.finish==='glass').length,6)
  assert.ok(visible(floor,[35,1.5,-5],[35,1.5,1]).includes('annex/1F/room-1'))
  assert.ok(visible(floor,[-3,5,-9],[-3,5,-3]).includes('main/2F/loft'))
  const first=compileLivePlan(initialPlanState(2))
  const next=compileLivePlan(initialPlanState(3),first).floor
  assert.equal(next.exterior.windows.length,3)
  assert.ok(visible(next,[14.4,1.7,-10],[14.4,1.7,-4]).includes('studio/1F/room-3'))
})
test('residence daylight keeps its four emitters, sun, transparent collision and baked frames',()=>{
  const rooms=models.residence(42).rooms.filter(r=>r.local.space.sun)
  assert.ok(rooms.length)
  for (const {local:{space}} of rooms) {
    const panes=space.faces.filter(f=>f.finish==='glass')
    assert.equal(panes.length,1)
    const pane=panes[0], sign=-Math.sign(pane.normal)
    const z=pane.min[2]-sign*0.4, direction=[0,0,sign]
    assert.equal(space.lights.filter(l=>l.kind==='window').length,4)
    assert.ok(trace(space.colliders,[0.67,1.5,z],direction)<1)
    assert.equal(trace(space.blockers,[0.67,1.5,z],direction),1)
    assert.ok(trace(space.blockers,[0,1.5,z],direction)<1)
    assert.ok(!unwrap(space.faces).charts.some(c=>c.face===pane))
  }
})

test('opaque panes stop visibility in both directions without changing light or collisions',()=>{
  const plan=(transparent)=>({rooms:[{id:'study',position:[0,0],size:[6,6],windows:[
    {side:'north',width:2,transparent},{side:'south',width:2,transparent:true}
  ]}]})
  const clear=compilePlanTree(floorPlanToTree(plan(true)))
  const floor=compilePlanTree(floorPlanToTree(plan(false)))
  const inside=[0,1.5,0], north=[0,1.5,-6], south=[0,1.5,6]
  assert.deepEqual(visible(floor,inside,north),['study'])
  assert.deepEqual(visible(floor,north,inside),['outside'])
  assert.deepEqual(visible(floor,south,inside),['outside','study'])
  assert.deepEqual(visible(floor,inside,south),['outside','study'])
  assert.deepEqual(floor.rooms,clear.rooms)
  assert.deepEqual(floor.colliders,clear.colliders)
  assert.equal(floor.exterior.space.faces.filter(f=>f.finish==='glass').length,1)
  const pane=floor.exterior.insidePanes.find(f=>f.color==='#e5f4ff')
  const back=floor.exterior.space.faces.find(f=>f.color==='#638590')
  assert.deepEqual(pane.min,back.min)
  assert.deepEqual(pane.max,back.max)
  assert.equal(pane.normal,-back.normal)
  assert.throws(()=>floorPlanToTree(plan('false')),/windows\[0\].transparent/)
  const bad=plan(true)
  bad.rooms[0].doors=[{side:'west',width:1,transparent:true}]
  assert.throws(()=>floorPlanToTree(bad),/doors\[0\].transparent/)
})

test('live panel switches one window without a rebake, persists through expansion, then restores it',()=>{
  let state=initialPlanState(), built=compileLivePlan(state)
  const first=built
  assert.equal(validPlanState([{...state[0],transparent:'false'}]),false)
  for (const action of ['window','lamp','add','window']) {
    state=editPlan(state,2,action)
    assert.ok(validPlanState(JSON.parse(JSON.stringify(state))))
    const next=compileLivePlan(state,built)
    if (action==='window') {
      assert.deepEqual(next.floor.colliders,built.floor.colliders)
      assert.notEqual(next.floor.exterior,built.floor.exterior)
      for (const r of built.floor.rooms) assert.equal(next.entries.get(r.id).room,r)
    }
    if (action==='lamp') assert.equal(next.floor.exterior,built.floor.exterior)
    const view=visible(next.floor,[7.2,1.6,-10],[7.2,1.6,-5],20)
    assert.equal(view.includes('studio/1F/room-2'),state[1].transparent)
    assert.equal(next.floor.exterior.windows.length,state.length-(state[1].transparent?0:1))
    assert.deepEqual(next.floor.exterior.space.colliders.slice(-24),first.floor.exterior.space.colliders.slice(-24))
    built=next
  }
  assert.equal(state[1].transparent,true)
})
