import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initialPlanState, editPlan, validPlanState, compileLivePlan, nextBay, roomId,
  liveWorldPlan, items, lamps, maxRooms } from '../src/samples/live-floorplan/plan.ts'
import { worldToTree } from '../src/samples/floorplan/world.ts'
import { compileWorldUpdate } from '../src/samples/floorplan/compile.ts'
import { inRoom } from '../src/runtime/editing.ts'
import { trace } from '../src/lighting/bake.ts'
import { unwrap } from '../src/lighting/atlas.ts'
import { findFaceOverlaps } from '../src/compile/overlaps.ts'
import { scenePositions } from '../src/compile/scene.ts'

test('only the last door adds a room, preserving all but the last corridor',()=>{
  let state=initialPlanState(1), built=compileLivePlan(state)
  for (let n=1;n<maxRooms;n++) {
    const x=(n-0.5)*7.2
    const passage = b=>trace(b.floor.colliders,[x-0.5,1.5,1.8],[1,0,0])
    assert.ok(passage(built)<1)
    const affected = nextBay(n)
    assert.ok(affected.some(r=>inRoom(r,{x:x+2,y:1.6,z:-3})))
    assert.ok(!affected.some(r=>inRoom(r,{x:x-1,y:1.6,z:1.8})))
    state=editPlan(state,n,'add')
    assert.equal(editPlan(state,n,'add'),'invalid')
    const next=compileLivePlan(state,built)
    assert.equal(passage(next),1)
    assert.deepEqual(affected.map(a=>a.bounds),next.floor.rooms.slice(-2).map(r=>r.bounds))
    assert.equal(next.floor.rooms.length,2*state.length)
    assert.equal(next.floor.portals.length,2*state.length)
    assert.equal(next.floor.portals.filter(p=>p.to==='outside').length,1)
    assert.deepEqual(findFaceOverlaps(next.floor),[])
    for (const [id,{room}] of built.entries) {
      assert.equal(next.entries.get(id).room.local===room.local,id!=='studio/1F/hall-'+n)
    }
    built=next
  }
  assert.equal(editPlan(state,maxRooms,'add'),'limit')
  assert.deepEqual(initialPlanState(999),state)
})
test('add and clear objects, change the furniture and light, preserve other bake zones',()=>{
  let state=initialPlanState(), built=compileLivePlan(state)
  const first=built
  const before=structuredClone(state)
  const room=b=>b.entries.get(roomId(2)).room
  const pot=b=>trace(b.floor.colliders,[4.65,0.8,-1.15],[0,-0.6,0])<1
  assert.equal(pot(built),false)
  for (const action of ['extra','item','lamp','extra','extra','extra']) {
    const prev=state
    state=editPlan(state,2,action)
    assert.notEqual(state,prev)
    assert.equal(prev[0],state[0])
    const next=compileLivePlan(state,built)
    assert.notEqual(room(next).local,room(built).local)
    for (const r of first.floor.rooms.filter(r=>r.id!==roomId(2))) assert.equal(next.entries.get(r.id).room,r)
    assert.equal(next.floor.exterior,first.floor.exterior)
    assert.equal(pot(next),state[1].extras>0)
    if (action==='lamp') assert.notDeepEqual(room(next).space.lights,room(built).space.lights)
    if (action==='item') assert.notDeepEqual(room(next).space.colliders,room(built).space.colliders)
    built=next
  }
  assert.equal(state[1].extras,0)
  assert.deepEqual(before,initialPlanState())
  const restored=compileLivePlan(JSON.parse(JSON.stringify(state)))
  assert.deepEqual(restored.floor.colliders,built.floor.colliders)
  assert.deepEqual(room(restored).space,room(built).space)
})
test('all combinations fit the JSON room and a lightmap with all additions',()=>{
  for(const item of items) for(const lamp of lamps) {
    const state=[{item,lamp,extras:3}]
    assert.ok(validPlanState(state))
    const {floor}=compileLivePlan(state)
    assert.deepEqual(findFaceOverlaps(floor),[],item+' '+lamp)
    const room=floor.rooms[1]
    assert.ok(unwrap(room.local.space.faces).size<=1024)
    assert.equal(trace(floor.colliders,[0,1.5,1],[0,0,-2.5]),1)
    assert.equal(trace(floor.colliders,[0,1.5,3],[0,0,1.2]),1)
  }
})
test('malformed instance state and unsupported edits are rejected',()=>{
  const state=initialPlanState(), d=state[0]
  for(const value of [null,[],[null],{},[...initialPlanState(maxRooms),d],[{...d,extras:-1}],
    [{...d,extras:4}],[{...d,lamp:'daylight'}],[{...d,item:'unknown'}],[{...d,objects:[]}]] )
    assert.equal(validPlanState(value),false)
  assert.equal(editPlan(state,3,'item'),'invalid')
  assert.equal(editPlan(state,1,'other'),'invalid')
})
test('a change of building pose reuses local lightmaps and moves portals and colliders',()=>{
  const tree=worldToTree(liveWorldPlan(initialPlanState()))
  const before=compileWorldUpdate(tree)
  tree.children[0].rotation=90
  tree.children[0].position=[8,0,0]
  const after=compileWorldUpdate(tree,before)
  const positions=scenePositions(after.floor.scene)
  for(const r of after.floor.rooms) {
    assert.equal(r.local,before.entries.get(r.id).room.local)
    assert.deepEqual(r.position,positions.get(r.id))
  }
  assert.equal(after.floor.portals[0].axis,0)
  assert.equal(trace(after.floor.colliders,[9,1.5,0],[-2,0,0]),1)
  assert.ok(trace(after.floor.colliders,[9,1.5,2],[-2,0,0])<1)
})
