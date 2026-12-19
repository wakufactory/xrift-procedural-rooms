import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera } from 'three'
import { compileResidence, residence } from '../src/samples/residence/layout.ts'
import { editRooms, inRoom, initialState, maxRooms, roomDesigns, validState } from '../src/samples/residence/edits.ts'
import { roomCache } from '../src/render/roomCache.ts'
import { roomVisibility } from '../src/runtime/visibility.ts'
import { unwrap } from '../src/lighting/atlas.ts'
import { samples, trace } from '../src/lighting/bake.ts'

const build = (state,prev) => compileResidence(roomDesigns(42,state),true,prev)
const edit = (state, number, patch) => editRooms(42,state,{kind:'change',number,patch},false)
const diff = (old, current) => current.floor.rooms.filter(r => old.entries.get(r.id)?.room !== r).map(r => r.id)

test('the live plan starts with the original 24 rooms and can be restored from shared state', () => {
  const initial = initialState()
  assert.deepEqual(build(initial).floor,residence(42))
  const custom = edit(initial,3,{type:'compact',item:'bedroom',lamp:'daylight',wall:'#005577',fabric:'#ccffcc'})
  const state = editRooms(42,custom,{kind:'add',patch:{type:'tall',item:'tea'}},false)
  assert.equal(state.count,25)
  assert.equal(initial.count,24)
  assert.deepEqual(initial.edits,{})
  const restored = JSON.parse(JSON.stringify(state))
  assert.ok(validState(42,restored))
  const designs = roomDesigns(42,restored)
  assert.equal(designs[2].height,2.6)
  assert.equal(designs[2].item,'bedroom')
  assert.equal(designs[24].item,'tea')
  assert.equal(designs[24].height,5.5)
  assert.deepEqual(build(restored).floor,build(state).floor)
})

test('each addition opens a sealed slot and extends the last partition at six-room intervals', () => {
  let state = initialState(1), prev = build(state)
  const camera = new PerspectiveCamera(60,1.45,0.03,80)
  for (let n = 2; n <= maxRooms; n++) {
    state = editRooms(42,state,{kind:'add'},false)
    const current = build(state,prev)
    const {floor} = current
    assert.equal(floor.rooms.length,n+Math.ceil(n/6)+Math.floor((n-1)/12))
    assert.equal(floor.portals.length,floor.rooms.length-1)
    const door = floor.portals.find(p => p.to === 'room-'+n)
    const x = (door.min[0]+door.max[0])/2, z = door.min[2], side = door.sign
    const y = door.min[1]
    const walk = f => trace(f.colliders,[x,y+1.5,z-0.7*side],[0,0,1.4*side])
    if ((n-1)%6) assert.ok(walk(prev.floor) < 1)
    else {
      const link = floor.portals.find(p => p.axis === 0 &&
        (p.from === door.from || p.to === door.from) && !p.from.startsWith('stairs'))
      const opening = (n-1)%12 ? link : floor.portals.find(p => p.to === 'stairs-'+((n-1)/12))
      const through = f => trace(f.colliders,[opening.min[0]-0.6,opening.min[1]+1.5,(opening.min[2]+opening.max[2])/2],[1,0,0])
      assert.ok(through(prev.floor)<1)
      assert.equal(through(floor),1)
    }
    assert.equal(walk(floor),1)
    assert.ok(trace(floor.colliders,[x,y+0.1,z],[0,-0.2,0]) < 1)
    const view = roomVisibility(floor)
    camera.position.set(x,y+1.6,1.8)
    camera.rotation.y = side < 0 ? 0 : Math.PI
    view.update(new Matrix4(),camera)
    assert.ok(view.visible.has(door.to))
    for (const old of prev.floor.rooms) {
      if (old.id.startsWith('room-')) assert.equal(current.entries.get(old.id).room,old)
    }
    for (const {min,max} of floor.colliders) assert.ok(min.every((v,i)=>max[i]>v))
    for (const id of diff(prev,current)) {
      const {space} = current.entries.get(id).room
      assert.ok(unwrap(space.faces).size<=640,id+' at '+n)
      assert.ok(space.blockers.length*2+space.lights.flatMap(samples).length*3+24<=224)
    }
    prev = current
  }
  assert.equal(editRooms(42,state,{kind:'add'},false),'limit')
})

test('furniture reuses the hall, lighting updates its hall, resizing updates the opening and physics', () => {
  let state = initialState()
  const before = build(state)
  state = edit(state,3,{item:'studio'})
  const furnished = build(state,before)
  assert.deepEqual(diff(before,furnished),['room-3'])
  state = edit(state,3,{lamp:'daylight'})
  const lit = build(state,furnished)
  assert.deepEqual(diff(furnished,lit),['hall-1','room-3'])
  assert.ok(lit.entries.get('room-3').room.space.sun)
  state = edit(state,3,{type:'compact'})
  const small = build(state,lit)
  const door = small.floor.portals.find(p => p.to==='room-3')
  assert.ok(Math.abs(door.max[1]-2.3)<1e-6)
  const lintel = f => trace(f.colliders,[10.65,2.5,0.5],[0,0,-1])
  assert.equal(lintel(lit.floor),1)
  assert.ok(lintel(small.floor)<1)
  assert.equal(small.entries.get('room-3').room.bounds.max[1],2.6)
  assert.equal(before.entries.get('room-3').room.bounds.max[1],8)
  assert.equal(before.entries.get('room-24').room,small.entries.get('room-24').room)
  assert.deepEqual(diff(small,build(state,small)),[])
})

test('reject invalid updates and edits affecting occupants at the entrance or inside', () => {
  const state = initialState(3)
  for (const patch of [{type:'compact'}, {type:'castle'}, {item:'constructor'}, {lamp:'bad'}, {wall:'x'}, {depth:1}]) {
    assert.equal(edit(state,3,patch),'invalid')
  }
  assert.equal(edit(state,4,{lamp:'daylight'}),'invalid')
  assert.equal(validState(42,{count:999,edits:{}}),false)
  assert.equal(validState(42,{count:1,edits:{1:{lamp:'toString'}}}),false)
  const room = build(state).entries.get('room-3').room
  assert.equal(inRoom(room,{x:10.65,y:1.6,z:1.8}),false)
  for (const z of [0.2,-1,-11.9]) {
    const action = {kind:'change',number:3,patch:{type:'standard'}}
    assert.equal(editRooms(42,state,action,inRoom(room,{x:10.65,y:1.6,z})),'occupied')
  }
})

test('finished and in-progress room resources survive unrelated edits and are disposed exactly once', () => {
  const disposed = []
  const cache = roomCache(room => ({room,dispose(){disposed.push(room)}}))
  const state = initialState(6)
  const first = build(state)
  const old = cache.sync(first.floor.rooms)
  const second = build(edit(state,2,{lamp:'daylight'}),first)
  const {added,removed,rooms} = cache.sync(second.floor.rooms)
  assert.deepEqual(added.map(r=>r.room.id),['hall-1','room-2'])
  assert.equal(old.rooms[1],rooms[1])
  assert.equal(old.rooms[4],rooms[4])
  assert.deepEqual(disposed,removed.map(r=>r.room))
  cache.dispose()
  cache.dispose()
  assert.equal(disposed.length,old.rooms.length+added.length)
  assert.equal(new Set(disposed).size,disposed.length)
})
