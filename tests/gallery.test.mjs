import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Builder, axes } from '../src/compile/space.ts'
import { spawnPose } from '../src/runtime/spawn.ts'
import { gallery } from '../src/samples/gallery.ts'
import { padding, unwrap } from '../src/lighting/atlas.ts'
import { bake, trace } from '../src/lighting/bake.ts'
import { geometry } from '../src/render/geometry.ts'
import { Vector3 } from 'three'

const floor = gallery()
const { position: spawn } = spawnPose(floor)
const space = floor.rooms[1].space

test('all six doorways and the hall clear a walking capsule, the partition and benches block it', () => {
  function clear(x, z) {
    const r = 0.4
    return floor.colliders.every(({ min, max }) => max[1] <= 0 || min[1] >= 1.6 ||
      Math.hypot(Math.max(0, min[0] - x, x - max[0]), Math.max(0, min[2] - z, z - max[2])) >= r)
  }
  for (let x = spawn[0]; x <= 10.65; x += 0.1) assert.ok(clear(x, spawn[2]))
  assert.equal(floor.portals.length, 6)
  for (const p of floor.portals) {
    const x = (p.min[0] + p.max[0]) / 2
    for (let d = -1; d <= 1.5; d += 0.1) {
      const z = p.min[2] + p.sign * d
      assert.ok(clear(x, z))
      assert.ok(trace(floor.colliders, [x, 0.01, z], [0, -0.02, 0]) < 1)
    }
    assert.ok(!clear(p.min[0] - 0.3, p.min[2]))
  }
  for (const x of [-3.55, 3.55]) {
    for (let z = spawn[2]; z >= -4; z -= 0.1) {
      assert.ok(clear(x, z))
      assert.ok(trace(floor.colliders, [x, 0.01, z], [0, -0.02, 0]) < 1)
    }
    assert.ok(!clear(x, -4.5))
  }
  assert.ok(!clear(0, -1))
  assert.ok(!clear(0, -0.1))
})

test('windows transmit light only, solid walls and mullions stop light, doors remain open', () => {
  const ray = (boxes, z) => trace(boxes, [-6.6, 1, z], [-1, 0, 0])
  assert.equal(ray(space.blockers, -5.6), 1)
  assert.ok(ray(floor.colliders, -5.6) < 1)
  assert.ok(ray(space.blockers, -4.95) < 1)
  assert.ok(ray(space.blockers, -6.6) < 1)
  assert.ok(trace(space.blockers, [-1, 2, -2], [2, 0, 0]) < 1)
  assert.equal(trace(space.blockers, [-3.55, 1, 1], [0, 0, -2]), 1)
})

for (const room of floor.rooms) {
  const { charts, size } = unwrap(room.space.faces)
  test(room.id + ' charts including gutters stay in bounds and never overlap', () => {
    const used = new Uint8Array(size * size)
    for (const { x, y, w, h } of charts) {
      assert.ok(x >= padding && y >= padding && x + w + padding <= size && y + h + padding <= size)
      for (let j = y - padding; j < y + h + padding; j++) {
        for (let i = x - padding; i < x + w + padding; i++) assert.equal(used[j * size + i]++, 0)
      }
    }
  })

  test(room.id + ' triangles face the intended side and all lit vertices have a second UV', () => {
    const faces = charts.map(c => c.face)
    const mesh = geometry(faces, new Map(charts.map(c => [c.face, c])), size)
    assert.equal(mesh.attributes.uv1.count, mesh.attributes.position.count)
    const point = i => new Vector3().fromBufferAttribute(mesh.attributes.position, mesh.index.getX(i))
    for (let i = 0; i < mesh.index.count; i += 3) {
      const { n, sign } = axes(faces[Math.floor(i / 6)].normal)
      const a = point(i)
      assert.ok(point(i + 1).sub(a).cross(point(i + 2).sub(a)).getComponent(n) * sign > 0)
    }
  })
}

test('AO darkens a floor edge even with no emitters', () => {
  const b = new Builder()
  b.face([0, 0, 0], [2, 0, 2], 2, '#fff')
  b.solid([-0.2, 0, 0], [0, 2, 2])
  const atlas = unwrap(b.space.faces)
  const { size, charts: [chart] } = atlas
  const pixels = new Uint8Array(size * size * 4)
  const stages = [...bake(b.space, atlas, pixels)]
  assert.equal(stages.filter(Boolean).length, 2)
  const sample = row => pixels[4 * ((chart.y + row) * size + chart.x + Math.floor(chart.w / 2))]
  assert.ok(sample(0) < sample(Math.floor(chart.h / 2)))
  assert.equal(sample(-1), sample(0))
})

test('full gallery bake has warm pendant light, two spot peaks, sun and window shadows', () => {
  const maps = floor.rooms.slice(1, 3).map(({ space }) => {
    const atlas = unwrap(space.faces)
    const pixels = new Uint8Array(atlas.size * atlas.size * 4)
    assert.equal([...bake(space, atlas, pixels)].filter(Boolean).length, 2)
    return { ...atlas, pixels }
  })
  function sample(finish, point) {
    const { size, charts, pixels } = maps[point[0] < 0 ? 0 : 1]
    const c = charts.find(({ face }) => face.finish === finish &&
      point.every((k, i) => k >= face.min[i] && k <= face.max[i]))
    assert.ok(c)
    const idx = (axis, length) => Math.floor(length * (point[axis] - c.face.min[axis]) /
      (c.face.max[axis] - c.face.min[axis]))
    const offset = 4 * ((c.y + idx(c.v, c.h)) * size + c.x + idx(c.u, c.w))
    return pixels.slice(offset, offset + 3)
  }
  const [red, , blue] = sample('stone', [3.55, 0, -2.4])
  assert.ok(red > blue * 1.5)
  const print = x => sample('print', [x, 1.83, -6.915])[0]
  assert.ok(print(2.72) > print(3.55) && print(4.38) > print(3.55))
  const day = z => sample('stone', [-3.55, 0, z])[0]
  assert.ok(day(-1.9) > day(-2.46) * 1.6)
})
