import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera } from 'three'
import { scenePositions, add } from '../src/compile/scene.ts'
import { findFaceOverlaps } from '../src/compile/overlaps.ts'
import { initialState, editRooms, getScene, replaceScene, validState } from '../src/samples/residence/edits.ts'
import { spawnPose } from '../src/runtime/spawn.ts'
import { roomVisibility } from '../src/runtime/visibility.ts'
import { trace } from '../src/lighting/bake.ts'
import { unwrap } from '../src/lighting/atlas.ts'
import { build } from './residence-fixture.mjs'

function close(a,b) {
  assert.ok(a.every((v,i)=>Math.abs(v-b[i])<1e-7),a+' != '+b)
}
function checkBoxes(boxes,old,delta) {
  assert.equal(boxes.length,old.length)
  boxes.forEach((box,i)=>{
    close(box.min,add(old[i].min,delta))
    close(box.max,add(old[i].max,delta))
  })
}

test('scene groups translate all four floors, portals, signs, spawn and slopes while keeping local bake inputs',()=>{
  const state = initialState(48), original = build(state)
  const tree = getScene(42,state)
  assert.deepEqual(replaceScene(42,state,tree),state)
  tree.position=[12,1,-20]
  tree.children=[{kind:'group',id:'building',position:[100,4,0],children:tree.children}]
  const delta=[112,5,-20]
  const next = replaceScene(42,state,tree)
  assert.deepEqual(next.edits,{})
  const moved = build(JSON.parse(JSON.stringify(next)),original)
  const positions=scenePositions(tree)
  const {floor}=moved
  for (const room of floor.rooms) {
    const old=original.entries.get(room.id).room
    assert.equal(room.local,old.local)
    close(room.position,positions.get(room.id))
    close(room.bounds.min,add(old.bounds.min,delta))
    assert.equal(room.local.bounds.min[1],0)
    if (room.id.startsWith('room-')) {
      close(room.local.bounds.min.slice(0,2),[-3.45,0])
      assert.equal(room.local.bounds.min[2],-room.local.bounds.max[2])
    }
    assert.ok(unwrap(room.local.space.faces).size<=640)
    for (const key of ['faces','blockers','colliders']) checkBoxes(room.space[key],old.space[key],delta)
    for (const key of ['lights','signs']) room.space[key].forEach((v,i)=>{
      const prev = old.space[key][i]
      close(v.position,add(prev.position,delta))
      if (v.target) close(v.target,add(prev.target,delta))
      assert.deepEqual(v.span,prev.span)
    })
  }
  checkBoxes(floor.portals,original.floor.portals,delta)
  checkBoxes(floor.colliders,original.floor.colliders,delta)
  floor.ramps.forEach((r,i)=>close(r.position,add(original.floor.ramps[i].position,delta)))
  for (const n of [undefined,1,14,47]) close(spawnPose(floor,n).position,add(spawnPose(original.floor,n).position,delta))
  assert.deepEqual(findFaceOverlaps(floor),[])
  const view=roomVisibility(floor), camera=new PerspectiveCamera(55,1.5,0.03,80)
  const [x,y,z]=positions.get('room-13')
  camera.position.set(x,y+1.6,z+floor.rooms.find(r=>r.id==='room-13').local.bounds.max[2]+2)
  view.update(new Matrix4(),camera)
  assert.deepEqual([...view.visible].sort(),['hall-3','room-13'])
})

test('a detached room moves its own shell and lights, closes both ends and reconnects when returned',()=>{
  const state=initialState(3), before=build(state), tree=getScene(42,state)
  const floor=tree.children[0]
  const [room]=floor.children.splice(2,1)
  assert.equal(room.id,'room-2')
  room.children=[{kind:'pointLight',id:'light',position:[0,1,0.25],power:[1,2,3]}]
  floor.children.push({kind:'group',id:'annex',position:[50,3,4],children:[room]})
  const changed=replaceScene(42,state,tree)
  assert.deepEqual(Object.keys(changed.edits),['2'])
  const b=build(changed,before)
  const r=b.entries.get(room.id).room
  close(r.position,[53.55,3,1.55])
  close(r.local.space.lights[0].position,[0,1,0.25])
  close(r.space.lights[0].position,[53.55,4,1.8])
  assert.equal(b.floor.portals.some(p=>p.to===room.id),false)
  assert.equal(b.entries.get('room-1').room,before.entries.get('room-1').room)
  const ray=(o,d)=>trace(b.floor.colliders,o,d)
  assert.ok(ray([3.55,1,0.5],[0,0,-1])<1)
  assert.ok(ray([53.55,4,3.5],[0,0,1])<1)
  assert.ok(ray([53.55,3.1,2],[0,-0.2,0])<1)
  assert.ok(ray([53.55,4,2],[4,0,0])<1)
  assert.equal(ray([3.55,0.1,-2],[0,-0.2,0]),1)
  const restored=getScene(42,changed)
  restored.children[0].children.at(-1).position=[0,0,0]
  const c=build(replaceScene(42,changed,restored),b)
  assert.deepEqual(c.floor.portals,before.floor.portals)
  assert.equal(trace(c.floor.colliders,[3.55,1,0.5],[0,0,-1]),1)
})

test('moving a floor seals the stairs, and an added room inherits its new parent transform',()=>{
  let state=initialState(13)
  const tree=getScene(42,state)
  tree.children[1].position=[50,12,20]
  state=replaceScene(42,state,tree)
  state=editRooms(42,state,{kind:'add'},false)
  assert.ok(validState(42,state))
  const {floor,entries}=build(state)
  assert.equal(floor.portals.some(p=>p.from==='stairs-1'),false)
  assert.ok(floor.portals.some(p=>p.to==='stairs-1'))
  close(entries.get('room-14').room.position,[74.85,12,13.8])
  assert.ok(trace(floor.colliders,[35.8,9.4,2.5],[-1,0,0])<1)
  assert.ok(trace(floor.colliders,[85,13,2.5+20],[1,0,0])<1)
  assert.deepEqual(findFaceOverlaps(floor),[])
})

test('unknown, missing, cyclic, duplicate, invalid or excessive scene nodes never commit',()=>{
  const state=initialState(3)
  const changes=[
    s=>s.children.pop(),
    s=>s.children.push(s.children[0]),
    s=>s.children[0].children.push(s.children[0]),
    s=>s.children.push({id:'extra',position:[0,0,0]}),
    s=>s.children[0].children[1].kind='hall',
    s=>s.position[1]=NaN,
    s=>s.children[0].children[1].position=s.children[0].children[2].position,
    s=>s.children[0].children[1].children[0].lamp='missing',
    s=>{for(let i=0;i<10;i++) s.children=[{id:'g'+i,kind:'group',position:[0,0,0],children:s.children}]},
  ]
  for (const change of changes) {
    const tree=getScene(42,state)
    change(tree)
    assert.equal(replaceScene(42,state,tree),undefined)
    assert.equal(validState(42,{...state,layout:tree}),false)
  }
})
