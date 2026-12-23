import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Builder } from '../src/compile/space.ts'
import { sampler } from '../src/compile/surfaces.ts'
import { unwrap } from '../src/lighting/atlas.ts'
import { bake, trace } from '../src/lighting/bake.ts'
import { geometry } from '../src/render/geometry.ts'
import { models } from '../src/samples/models.ts'

const color = '#fefefe'
function meshFor(faces) {
  const { charts, size } = unwrap(faces)
  return geometry(faces, new Map(charts.map(c => [c.face,c])), size)
}

test('all four primitive types merge with rectangles, with consistent winding and UVs', () => {
  const b = new Builder()
  b.sphere([0,1,0], [0.6,0.2,0.38], color)
  b.cylinder([1,0,0], 0.6, 1.4, color, { top:0.29 })
  for (const n of [1,-1,2,-2,3,-3]) b.disc([2,1,0],0.1,n,color)
  b.triangle([1,0,0],[2,1,0],[1,1,1],color)
  for (const face of b.space.faces) {
    const s = sampler(face.surface)
    const g = meshFor([face])
    const pos = g.attributes.position, uv = g.attributes.uv
    for (let i = 0; i < g.index.count; i+=3) {
      const ids = [i,i+1,i+2].map(j => g.index.getX(j))
      const [p,q,r] = ids.map(k => new Vector3().fromBufferAttribute(pos,k))
      s.set(ids.reduce((a,k) => a+uv.getX(k),0)/3, ids.reduce((a,k) => a+uv.getY(k),0)/3)
      assert.ok(q.sub(p).cross(r.sub(p)).dot(s.n) > 0, face.surface.kind)
    }
    g.dispose()
  }
  b.block([0,0,0],[1,1,1],color)
  const g = meshFor(b.space.faces)
  assert.equal(g.groups.length,0)
  for (const key of ['uv','uv1','color']) assert.equal(g.attributes[key].count,g.attributes.position.count)
  assert.ok(g.attributes.uv1.array.every(v => v > 0 && v < 1))
  g.dispose()
  assert.equal(b.space.colliders.length,1)
  assert.throws(() => b.triangle([0,0,0],[1,0,0],[2,0,0],color))
})

test('ellipsoid and tapered cylinder cast curved shadows while keeping simple colliders', () => {
  const b = new Builder()
  const solid = { collision:true, shadow:true }
  b.sphere([0,0,0],[1,2,1],color,solid)
  b.cylinder([4,0,0],1,2,color,{...solid,top:0.5})
  const {blockers,colliders} = b.space
  assert.ok(trace(colliders,[0.9,1.8,2],[0,0,-4]) < 1)
  assert.equal(trace(blockers,[0.9,1.8,2],[0,0,-4]),1)
  assert.equal(trace(blockers,[0,0,2],[0,0,-4]),0.25)
  assert.ok(Math.abs(trace(blockers,[0,1.2,2],[0,0,-4])-0.3) < 1e-8)
  assert.equal(trace(blockers,[4,1,2],[0,0,-4]),0.3125)
  assert.equal(trace(blockers,[4,3,0],[0,-4,0]),0.25)
  assert.equal(trace(blockers,[4.75,3,0],[0,-4,0]),0.5)
  assert.equal(trace(blockers,[4.9,1.9,2],[0,0,-4]),1)
})

test('light is continuous at the seam and poles, and falls off on the back side', () => {
  const b = new Builder()
  b.sphere([0,0,0],1,color,{shadow:true})
  b.space.lights.push({kind:'point',position:[0,0,3],power:[12,8,4]})
  const atlas = unwrap(b.space.faces)
  const data = new Uint8Array(4*atlas.size**2)
  for (const _ of bake(b.space,atlas,data)) {}
  const {x,y,w,h} = atlas.charts[0]
  const red = (i,j) => data[4*((j+y)*atlas.size+i+x)]
  for (let j=0;j<h;j++) assert.equal(red(0,j),red(w-1,j))
  for (const j of [0,h-1]) for (let i=0;i<w;i++) assert.equal(red(i,j),red(0,j))
  assert.ok(red(0,(h-1)/2) > red((w-1)/2,(h-1)/2)*2)
})

test('the 24 furnished rooms use all four detail primitives within the material batch budget', () => {
  const kinds = new Set()
  const rooms = models.residence(42).rooms.filter(r => r.id.startsWith('room-'))
  assert.equal(rooms.length,24)
  for (const {local} of rooms) {
    const {faces} = local.space
    const finishes = new Set(faces.map(f => f.finish))
    finishes.delete('print')
    assert.deepEqual(finishes,new Set(['stone','plaster',local.space.sun ? 'glass' : 'unlit']))
    assert.ok(faces.some(f => f.surface))
    for (const face of faces) if (face.surface) kinds.add(face.surface.kind)
  }
  assert.deepEqual(kinds,new Set(['sphere','cylinder','disc','triangle']))
})
