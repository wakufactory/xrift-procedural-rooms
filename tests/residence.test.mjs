import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera } from 'three'
import { furniture } from '../src/samples/residence/furniture.ts'
import { lighting } from '../src/samples/residence/lighting.ts'
import { compileResidence } from '../src/samples/residence/layout.ts'
import { models, selectModel } from '../src/samples/models.ts'
import { worldConfig } from '../src/config.ts'
import { plan, sizes } from '../src/samples/residence/plan.ts'
import { unwrap } from '../src/lighting/atlas.ts'
import { samples, trace } from '../src/lighting/bake.ts'
import { roomVisibility } from '../src/runtime/visibility.ts'

const themes = {item:Object.keys(furniture),lamp:Object.keys(lighting)}
const singleLevel = seed => compileResidence(plan(seed),{stacked:false}).floor
const floor = singleLevel(42)
const doors = floor.portals.filter(p => p.axis === 2)
const links = floor.portals.filter(p => p.axis === 0)

test('a valid development model overrides the configured default', t => {
  const original = worldConfig.model
  t.after(() => { worldConfig.model = original })
  worldConfig.model = original === 'floorplan' ? 'residence' : 'floorplan'
  for (const name of Object.keys(models)) assert.equal(selectModel(name),name)
  for (const name of [null, '', 'unknown', 'constructor']) assert.equal(selectModel(name),worldConfig.model)
})

test('the registered worlds and single-level test layout are available', () => {
  assert.deepEqual(Object.keys(models).sort(),['floorplan','live-floorplan','residence'])
  assert.equal(floor.rooms.length, 28)
  assert.equal(new Set(floor.rooms.map(r => r.id)).size, 28)
  assert.equal(doors.length, 24)
  assert.equal(links.length, 3)
  assert.deepEqual(plan(42), plan(42))
  assert.notDeepEqual(plan(42), plan(43))
  assert.deepEqual(floor.rooms[1], singleLevel(42).rooms[1])
  assert.notDeepEqual(floor.rooms[1], singleLevel(43).rooms[1])
})

test('24 unique pairs distribute the registered furniture and lighting evenly', () => {
  for (let seed = 0; seed < 65; seed++) {
    const designs = plan(seed)
    const pairs = designs.map(d => d.item + '/' + d.lamp)
    assert.equal(pairs.length, 24)
    assert.equal(new Set(pairs).size, 24)
    for (const [key,names] of Object.entries(themes)) {
      const counts = new Map()
      for (const d of designs) counts.set(d[key], 1+(counts.get(d[key]) ?? 0))
      assert.deepEqual(new Set(counts.keys()),new Set(names))
      const average = designs.length / names.length
      assert.ok([...counts.values()].every(n => n === Math.floor(average) || n === Math.ceil(average)))
    }
  }
})

test('room sizes vary without rerolling the furniture, lamps or entrance locations', () => {
  const standard = compileResidence(plan(42,false),{stacked:false}).floor
  for (let seed = 0; seed < 65; seed++) {
    const designs = plan(seed), fixed = plan(seed,false)
    const counts = {}
    for (const [i,d] of designs.entries()) {
      counts[d.type] = (counts[d.type] ?? 0) + 1
      assert.equal(fixed[i].type,'standard')
      for (const key of ['item','lamp','wall','fabric','dx','mirror']) assert.equal(d[key],fixed[i][key])
    }
    assert.deepEqual(counts,{compact:4, standard:8, long:6, tall:4, atrium:2})
  }
  for (const p of doors) {
    const previous = standard.portals.find(v => v.to === p.to)
    assert.deepEqual(previous.min,p.min)
    assert.equal(previous.max[1],2.85)
  }
})

test('room bounds, ceiling, both side walls, back and lintel match the plan', () => {
  const designs = plan(42)
  const close = (v,w) => assert.ok(Math.abs(v-w) < 1e-6, v + ' != ' + w)
  for (const [i,p] of doors.entries()) {
    const {depth,height} = sizes[designs[i].type]
    const {bounds:{min,max},space} = floor.rooms.find(r => r.id === p.to)
    const x = (p.min[0]+p.max[0])/2, z = p.min[2], s = p.sign
    close(max[0]-min[0],6.9)
    close(max[2]-min[2],depth)
    close(max[1],height)
    close(p.max[1],Math.min(2.85,height-0.3))
    assert.ok(space.faces.some(f => f.normal === -2 && f.min[1] === height && f.max[1] === height))
    close(trace(floor.colliders,[x,1.6,z+s*0.5],[0,10,0])*10,height-1.6)
    close(trace(floor.colliders,[x,p.max[1]+0.05,z-s*0.5],[0,0,s]),0.3)
    close(trace(floor.colliders,[x,p.max[1]-0.05,z-s*0.5],[0,0,s]),1)
    close(trace(floor.colliders,[x+3,1.6,z+0.1*s],[0,0,15*s])*15,depth-0.1)
    for (const sign of [-1,1]) {
      close(trace(floor.colliders,[x,height-0.05,z+s*(depth-0.1)],[4*sign,0,0])*4,3.45)
    }
  }
})

function walk(x, z) {
  for (const { min, max } of floor.colliders) {
    if (max[1] <= 0 || min[1] >= 1.8) continue
    const d = Math.hypot(Math.max(0,min[0]-x,x-max[0]), Math.max(0,min[2]-z,z-max[2]))
    assert.ok(d > 0.4, 'blocked at ' + x + ', ' + z)
  }
  assert.ok(trace(floor.colliders, [x,0.01,z], [0,-0.02,0]) < 1)
}

test('continuous capsule paths across the three partitions and through all 24 entrances', () => {
  for (let x = -3.55; x <= 74.55; x += 0.1) {
    const link = links.find(p => Math.abs(x-p.min[0]) < 1.5)
    walk(x, link ? (link.min[2]+link.max[2])/2 : 1.8)
  }
  for (const link of links) {
    for (const x of [link.min[0]-1.5, link.min[0]+1.5]) {
      for (let z = 0.9; z <= 2.7; z += 0.1) walk(x, z)
    }
  }
  const designs = plan(42)
  for (const [i,p] of doors.entries()) {
    const x = (p.min[0]+p.max[0])/2, z = p.min[2], compact = designs[i].type === 'compact'
    for (let d = -3.1; d < (compact ? 0.75 : 2.1); d += 0.1) walk(x,z+d*p.sign)
    if (compact) {
      // 小部屋は入口から家具の脇へ曲がり、奥の壁まで進む。
      const side = designs[i].mirror*p.sign
      for (let dx = 0; dx < 2.85; dx += 0.1) walk(x+dx*side,z+0.65*p.sign)
      for (let d = 0.65; d < 4.05; d += 0.1) walk(x+2.85*side,z+d*p.sign)
    }
  }
})

test('all combinations fit mobile shader and atlas budgets, keep clear of entries and have working lamps', () => {
  const checked = new Set()
  for (let seed = 0; seed < 65; seed++) {
    const designs = plan(seed)
    for (const { id, space, bounds, local } of models.residence(seed).rooms) {
      const isRoom = id.startsWith('room-')
      const n = Number(id.split('-')[1])
      if (isRoom) {
        const {item, lamp, type, depth} = designs[n-1]
        checked.add(item + '/' + lamp)
        assert.equal(!!space.sun, lamp === 'daylight')
        const door = doors[n-1]
        for (const box of space.colliders) {
          const z = door.sign > 0 ? box.min[2] : box.max[2]
          assert.ok((z-door.min[2])*door.sign > (type === 'compact' ? 1.2 : 2.5))
        }
        for (const light of space.lights.flatMap(samples)) {
          const d = (light.position[2]-door.min[2])*door.sign
          if (d < 0) continue // 廊下の光
          assert.ok(d <= depth+0.101)
          assert.ok(light.position[1] > bounds.min[1] && light.position[1] < bounds.max[1])
        }
      }
      assert.ok(space.lights.length > 0)
      assert.ok(space.blockers.length*2 + space.lights.flatMap(samples).length*3 + 24 <= 224)
      const atlas = unwrap(local.space.faces)
      assert.ok(atlas.size <= 640)
      const ground = atlas.charts.find(c => c.face.finish === 'stone')
      assert.ok(ground.w >= (ground.face.max[2]-ground.face.min[2])*30)
      assert.ok(ground.h >= (ground.face.max[0]-ground.face.min[0])*30)
      for (const face of space.faces) {
        for (let axis=0;axis<3;axis++) {
          assert.ok(face.min[axis] >= bounds.min[axis]-0.201 && face.max[axis] <= bounds.max[axis]+0.201)
        }
      }
    }
  }
  for (const item of themes.item) for (const lamp of themes.lamp) {
    assert.ok(checked.has(item+'/'+lamp), 'missing combination '+item+'/'+lamp)
  }
})

test('room visibility crosses every X and Z portal, and stops at the staggered partitions', () => {
  const visibility = roomVisibility(floor)
  const camera = new PerspectiveCamera(60, 1.45, 0.03, 80)
  function view(x, z, yaw) {
    camera.position.set(x,1.58,z)
    camera.rotation.y = yaw
    visibility.update(new Matrix4(), camera)
    return [...visibility.visible].sort()
  }
  for (const [i,p] of doors.entries()) {
    const x = (p.min[0]+p.max[0])/2, yaw = p.sign < 0 ? 0 : Math.PI
    assert.deepEqual(view(x,1.8,yaw), [p.from,p.to])
    assert.deepEqual(view(x,p.min[2]+p.sign,yaw), [p.to])
    const {depth,height} = plan(42)[i]
    camera.position.set(x,height-0.3,p.min[2]+p.sign*(depth-0.4))
    visibility.update(new Matrix4(),camera)
    assert.deepEqual([...visibility.current],[p.to])
    assert.deepEqual([...visibility.visible],[p.to])
  }
  for (const link of links) {
    const z = (link.min[2]+link.max[2])/2
    assert.ok(view(link.min[0]-1,z,-Math.PI/2).includes(link.to))
    assert.ok(view(link.min[0]+1,z,Math.PI/2).includes(link.from))
  }
  assert.ok(!view(-3.55,2.9,-Math.PI/2).includes('hall-4'))
  assert.ok(!view(73,2.9,Math.PI/2).includes('hall-1'))
})
