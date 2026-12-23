import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Builder, axes } from '../src/compile/space.ts'
import { models } from '../src/samples/models.ts'
import { padding, unwrap } from '../src/lighting/atlas.ts'
import { bake } from '../src/lighting/bake.ts'
import { geometry } from '../src/render/geometry.ts'
import { Vector3 } from 'three'

const floor = models.floorplan()
for (const room of floor.rooms) {
  const { charts, size } = unwrap(room.local.space.faces)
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
    const faces = charts.map(c => c.face).filter(f=>!f.surface)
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
