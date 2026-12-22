import { test } from 'node:test'
import assert from 'node:assert/strict'
import { visitObjects } from '../src/compile/objectTree.ts'
import { initialState, getRoom, replaceRoom, editRooms, validState } from '../src/samples/residence/edits.ts'
import { unwrap } from '../src/lighting/atlas.ts'
import { build, changed } from './residence-fixture.mjs'

const save = (state,tree) => editRooms(42,state,replaceRoom(tree),false)
const room = (built,n) => built.entries.get('room-'+n).room
const desk = () => ({
  id:'work',kind:'group',position:[0,0,-0.4],children:[
    {id:'desk',kind:'table',size:[1.6,0.8,0.8],color:'#876345',children:[
      {id:'tea',kind:'cup',position:[-0.4,0.8,0],color:'#881133'},
      {id:'lamp',kind:'pointLight',position:[0.4,1.2,0],power:[3,2,1]},
    ]},
    {id:'seat',kind:'chair',position:[0,0,0.9],color:'#228844',direction:-1},
  ],
})

test('seeded rooms expose editable preset nodes and retain legacy changes across JSON sync', () => {
  const initial = initialState()
  const tree = getRoom(42,initial,3)
  assert.equal(tree.id,'room-3')
  assert.equal(tree.children[0].lamp,'cascade')
  assert.equal(tree.children[1].item,'gallery')
  tree.children[0].lamp = 'daylight'
  tree.children[1].item = 'studio'
  tree.type = 'compact'
  tree.wall = '#221100'
  tree.children.push({kind:'group',id:'extra',children:[]})
  const state = save(initial,tree)
  assert.ok(validState(42,state))
  assert.deepEqual(getRoom(42,state,3),tree)
  tree.children.pop()
  assert.equal(getRoom(42,state,3).children.length,3)
  const before = build(state)
  assert.ok(room(before,3).space.sun)
  assert.equal(room(before,3).bounds.max[1],2.6)
  assert.ok(Math.abs(before.floor.portals.find(p=>p.to==='room-3').max[1]-2.3)<1e-6)
  const restored = JSON.parse(JSON.stringify(state))
  const next = editRooms(42,restored,{kind:'change',number:3,patch:{lamp:'track',item:'dining'}},false)
  const result = getRoom(42,next,3)
  assert.equal(result.children[0].lamp,'track')
  assert.equal(result.children[1].item,'dining')
  assert.equal(result.children[2].id,'extra')
  assert.equal(room(build(next,before),3).space.sun,undefined)
  assert.equal(getRoom(42,initial,3).children[0].lamp,'cascade')
})

test('nested translations move meshes, colliders, shadows and light across both sides and storeys', () => {
  for (const n of [1,4,13,16]) {
    const initial = initialState()
    const tree = getRoom(42,initial,n)
    tree.type = 'standard'
    tree.children = [desk()]
    const positions = {}
    visitObjects(tree,(o,p)=>{positions[o.id]=p})
    assert.deepEqual(positions.lamp,[0.4,1.2,-0.4])
    const state = save(initial,tree)
    const a = build(state)
    tree.children[0].position[0] = 1
    const moved = save(state,tree)
    const b = build(moved,a)
    const door = b.floor.portals.find(p=>p.to===tree.id)
    assert.deepEqual(changed(a,b).sort(),[door.from,tree.id].sort())
    const old = room(a,n).space, updated = room(b,n).space
    const close = (a,b) => assert.ok(Math.abs(a-b)<1e-6)
    close(updated.lights[0].position[1],door.min[1]+1.2)
    close(updated.lights[0].position[2],door.min[2]+3.4*door.sign-0.4)
    close(updated.lights[0].position[0]-old.lights[0].position[0],1)
    for (const key of ['faces','colliders','blockers']) {
      const obj = s => s[key].find(x=>Math.abs(x.max[1]-door.min[1]-0.8)<1e-6 && x.max[0]-x.min[0]>1.5)
      close(obj(updated).min[0]-obj(old).min[0],1)
    }
    const saucer = updated.faces.find(f=>f.surface?.kind==='cylinder' && f.surface.bottom===0.11)
    close(saucer.surface.base[1],door.min[1]+0.8)
    assert.deepEqual(build(JSON.parse(JSON.stringify(moved))).floor,b.floor)
    assert.ok(unwrap(updated.faces).size<=1024)
  }
})

test('adding and removing a subtree reuses every other room and permits an empty room', () => {
  const initial = initialState(3), before = build(initial)
  const tree = getRoom(42,initial,3)
  tree.children.push(desk())
  const state = save(initial,tree)
  const added = build(state,before)
  assert.deepEqual(changed(before,added),['room-3'])
  assert.equal(room(added,3).space.lights.length,room(before,3).space.lights.length+1)
  tree.children.pop()
  assert.deepEqual(build(save(state,tree),added).floor,before.floor)
  tree.children = []
  const empty = save(state,tree), cleared = build(empty,added)
  assert.deepEqual(changed(added,cleared).sort(),['hall-1','room-3'])
  assert.deepEqual(changed(cleared,build(empty,cleared)),[])
  assert.equal(room(cleared,3).space.lights.every(l=>l.kind==='strip'),true)
  const restored = editRooms(42,empty,{kind:'change',number:3,patch:{item:'gallery',lamp:'cascade'}},false)
  assert.deepEqual(build(restored,cleared).floor,before.floor)
})

test('invalid trees, out-of-bounds descendants and occupied rooms never commit', () => {
  const initial = initialState(3), tree = getRoom(42,initial,3)
  assert.equal(getRoom(42,initial,4),undefined)
  assert.equal(editRooms(42,initial,replaceRoom(tree),true),'occupied')
  const loop = desk()
  loop.children.push(loop)
  for (const children of [
    [loop], [desk(),desk()], [{kind:'group',id:'extra',children:[tree.children[0]]}],
    [{kind:'group',id:'moved',position:[3,0,0],children:[desk()]}],
    [{id:'bad',kind:'pointLight',power:[Infinity,0,1]}],
    [{kind:'lighting',id:'lamp',lamp:'constructor'}],
    [{id:'unknown',kind:'script'}], [null], Array(1),
    [{id:'box',kind:'box',size:[0,0,0],color:'#abcdef'}],
    Array.from({length:65},(_,i)=>({id:'obj'+i,kind:'group'})),
  ]) {
    assert.equal(save(initial,{...tree,children}),'invalid')
    assert.equal(validState(42,{count:3,edits:{3:{children}}}),false)
  }
  assert.deepEqual(initial.edits,{})
})

test('a round trip without changes keeps every room, an explicit subtree can accompany a preset on add', () => {
  const initial = initialState(2)
  const before = build(initial)
  const state = save(initial,getRoom(42,initial,2))
  assert.deepEqual(changed(before,build(state,before)),[])
  const next = editRooms(42,state,{kind:'add',patch:{children:[desk()],lamp:'daylight'}},false)
  const tree = getRoom(42,next,3)
  assert.equal(tree.children[0].lamp,'daylight')
  assert.equal(tree.children[1].id,'work')
  assert.ok(room(build(next),3).space.sun)
})

test('wall-mounted lights validate offsets against the correct wall on both sides of a hall', () => {
  const initial = initialState()
  for (const [n, inward] of [[1,1],[4,-1],[10,-1]]) {
    const tree = getRoom(42,initial,n)
    tree.type = 'standard'
    tree.children = [{kind:'lighting',id:'panel',lamp:'sunset',position:[0,0,inward]}]
    const saved = save(initial,tree)
    assert.notEqual(saved,'invalid')
    const panel = room(build(saved),n).local.space.lights[0]
    assert.ok(Math.abs(panel.position[2] + inward*2.23) < 1e-6)
    tree.children[0].position[2] = -inward
    assert.equal(save(initial,tree),'invalid')
  }
})
