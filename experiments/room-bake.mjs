// 6 × 6 × 3 m の室内6面に対する CPU ベイクの費用を測る。XRift や GPU は含まない。
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'

// 各面は法線軸、内向きの符号、面の座標で表す。
const size = [6, 3, 6]
const faces = size.flatMap((length, axis) => [[axis, 1, 0], [axis, -1, length]])
const boxes = faces.map(([axis, sign, plane]) => {
  const min = [0, 0, 0]
  const max = [...size]
  min[axis] = Math.min(plane, plane - sign * 0.2)
  max[axis] = Math.max(plane, plane - sign * 0.2)
  return [min, max]
})
boxes.push([[2.7, 0, 2.7], [3.3, 3, 3.3]])
const lights = [[1.5, 2.8, 3], [4.5, 2.8, 3]]

// p + t * delta (0 <= t <= 1) と直方体との交差。
function blocked(p, delta) {
  for (const [min, max] of boxes) {
    let near = 0
    let far = 1
    for (let i = 0; i < 3; i++) {
      if (delta[i] === 0) {
        if (p[i] < min[i] || p[i] > max[i]) { far = -1; break }
        continue
      }
      const a = (min[i] - p[i]) / delta[i]
      const b = (max[i] - p[i]) / delta[i]
      near = Math.max(near, Math.min(a, b))
      far = Math.min(far, Math.max(a, b))
      if (near > far) break
    }
    if (near <= far) return true
  }
  return false
}

const rays = 8
const radius = 0.6
const surfaces = faces.map(([axis, sign, plane]) => {
  const u = (axis + 1) % 3
  const v = (axis + 2) % 3
  const samples = Array.from({ length: rays }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / rays)
    const angle = i * Math.PI * (3 - Math.sqrt(5))
    const d = [0, 0, 0]
    d[u] = radius * r * Math.cos(angle)
    d[v] = radius * r * Math.sin(angle)
    d[axis] = radius * sign * Math.sqrt(1 - r * r)
    return d
  })
  return { axis, sign, plane, u, v, samples }
})

function bake(density, rgba) {
  const p = [0, 0, 0]
  const delta = [0, 0, 0]
  let offset = 0
  for (const { axis, sign, plane, u, v, samples } of surfaces) {
    p[axis] = plane + sign * 0.002
    for (let y = 0; y < size[v] * density; y++) {
      p[v] = (y + 0.5) / density
      for (let x = 0; x < size[u] * density; x++) {
        p[u] = (x + 0.5) / density
        let visible = 0
        for (const ray of samples) if (!blocked(p, ray)) visible++
        let light = 0.2 * visible / rays
        for (const lamp of lights) {
          for (let i = 0; i < 3; i++) delta[i] = lamp[i] - p[i]
          if (blocked(p, delta)) continue
          const d2 = delta[0] ** 2 + delta[1] ** 2 + delta[2] ** 2
          light += 3 * sign * delta[axis] / (Math.sqrt(d2) * (1 + d2))
        }
        const value = Math.round(Math.min(light, 1) * 255)
        rgba[offset++] = value
        rgba[offset++] = value
        rgba[offset++] = value
        rgba[offset++] = 255
      }
    }
  }
  return offset
}

assert.equal(blocked([1, 1, 3], [4, 0, 0]), true)
assert.equal(blocked([1, 1, 1], [4, 0, 0]), false)
assert.equal(blocked([1, 1, 3], [1, 0, 0]), false)
assert.equal(blocked([1, 1, 1], [0, -1.1, 0]), true)
for (const density of [4, 8, 12, 16]) {
  const texels = 144 * density ** 2
  const rgba = new Uint8Array(texels * 4)
  for (let i = 0; i < 5; i++) assert.equal(bake(density, rgba), rgba.length)
  const timings = Array.from({ length: 21 }, () => {
    const start = performance.now()
    bake(density, rgba)
    return performance.now() - start
  }).sort((a, b) => a - b)
  console.log(density, 'texels/m', texels, 'texels', texels * (rays + lights.length),
    'rays', timings[10].toFixed(2), 'ms median')
}
