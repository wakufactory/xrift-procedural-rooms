import { sampler } from '../compile/surfaces.ts'
import type { Blocker, Emitter, Space, Vec } from '../compile/space.ts'
import { dilate, range, smoothPreview, type Chart, type Atlas } from './atlas.ts'

// p + t*d (0..1) の最近接遮蔽。交差しない場合は1。面の法線側から発射する。
export function trace(boxes: Blocker[], p: Vec, d: Vec) {
  const ix = 1 / (d[0] || 1e-12), iy = 1 / (d[1] || 1e-12), iz = 1 / (d[2] || 1e-12)
  let hit = 1
  for (let i = 0; i < boxes.length; i++) {
    const { min, max, shape } = boxes[i]
    const x1 = (min[0] - p[0]) * ix, x2 = (max[0] - p[0]) * ix
    let near = Math.max(0, Math.min(x1, x2)), far = Math.min(hit, Math.max(x1, x2))
    if (near > far) continue
    const z1 = (min[2] - p[2]) * iz, z2 = (max[2] - p[2]) * iz
    near = Math.max(near, Math.min(z1, z2))
    far = Math.min(far, Math.max(z1, z2))
    if (near > far) continue
    const y1 = (min[1] - p[1]) * iy, y2 = (max[1] - p[1]) * iy
    near = Math.max(near, Math.min(y1, y2))
    far = Math.min(far, Math.max(y1, y2))
    if (near > far) continue
    if (shape) {
      // 外接箱に入る点を起点にすれば、遠い光源でも桁落ちを抑えられる。
      const x = p[0]+near*d[0]-(min[0]+max[0])*0.5
      const y = p[1]+near*d[1]-(min[1]+max[1])*0.5
      const z = p[2]+near*d[2]-(min[2]+max[2])*0.5
      let a: number, b: number, c: number
      if (shape === 'sphere') {
        const sx = 2/(max[0]-min[0]), sy = 2/(max[1]-min[1]), sz = 2/(max[2]-min[2])
        const vx = d[0]*sx, vy = d[1]*sy, vz = d[2]*sz
        a = vx*vx + vy*vy + vz*vz
        b = x*sx*vx + y*sy*vy + z*sz*vz
        c = (x*sx)**2 + (y*sy)**2 + (z*sz)**2 - 1
      } else {
        const slope = (shape.top-shape.bottom)/(max[1]-min[1])
        const radius = (shape.top+shape.bottom)*0.5+slope*y, dr = slope*d[1]
        a = d[0]**2 + d[2]**2 - dr*dr
        b = x*d[0] + z*d[2] - radius*dr
        c = x*x + z*z - radius*radius
      }
      // 内部や底面から入った場合はそのまま採用。それ以外は側面との最初の交点を求める。
      if (c > 0) {
        const disc = b*b-a*c
        if (disc < 0) continue
        const denom = Math.sqrt(disc)-b
        if (denom <= 0) continue
        near += c/denom
        if (near > far) continue
      }
    }
    hit = near
  }
  return hit
}

export function samples(light: Emitter) {
  const { position, span, power, target, spread = 0 } = light
  const count = span ? 4 : 1
  const direction = target?.map((x, i) => x - position[i])
  const length = direction ? Math.hypot(...direction) : 1
  return Array.from({ length: count }, (_, j) => ({
    position: position.map((x, i) => x + ((j + 0.5) / count - 0.5) * (span?.[i] ?? 0)),
    power: power.map(x => x / count),
    direction: direction?.map(x => x / length),
    cut: Math.cos(spread),
    down: light.kind === 'strip',
  }))
}

export function hemisphere(c: Pick<Chart, 'u' | 'v' | 'n' | 'sign'>) {
  return Array.from({ length: 16 }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / 16)
    const angle = i * 2.39996323
    const d: Vec = [0, 0, 0]
    d[c.u] = 0.7 * r * Math.cos(angle)
    d[c.v] = 0.7 * r * Math.sin(angle)
    d[c.n] = 0.7 * c.sign * Math.sqrt(1 - r * r)
    return d
  })
}

export const jitter = [1, 3, 0, 2]
const vector = (): Vec => [0, 0, 0]

// 各タイルの終了時に中断可能。粗い段階でもチャートの全画素を埋める。
export function* bake(space: Space, { charts, size }: Atlas, pixels: Uint8Array) {
  const lights = space.lights.flatMap(samples)
  const sun = vector()
  if (space.sun) {
    const length = Math.hypot(...space.sun.direction)
    for (let i = 0; i < 3; i++) sun[i] = 1000 * space.sun.direction[i] / length
  }
  const p = vector(), d = vector(), rgb = vector()
  const boxes = space.blockers
  for (const step of [5, 1]) {
    for (const chart of charts) {
      const { n, sign, u, v, face, w, h, x, y } = chart
      const surface = face.surface && sampler(face.surface)
      const rays = hemisphere(surface ? {u:0,v:1,n:2,sign:1} : chart)
      const ray = vector()
      const normal = vector()
      normal[n] = sign
      const dot = (a: Vec) => a[0]*normal[0]+a[1]*normal[1]+a[2]*normal[2]
      const { min, max } = face
      // 近傍の直方体だけがAOに寄与する。面の裏にある光源も除く。
      const nearby = boxes.filter(box => [0, 1, 2].every(k =>
        box.max[k] >= min[k] - 0.7 && box.min[k] <= max[k] + 0.7))
      const lamps = surface ? lights : lights.filter(l => sign * (l.position[n] - (sign > 0 ? max[n] : min[n])) > 0)
      p[n] = (sign > 0 ? max[n] : min[n]) + sign * 0.002
      let work = 0
      for (let j = 0; j < h; j += step) {
        const endY = Math.min(h, j + step)
        p[v] = min[v] + (max[v] - min[v]) * (j + endY) / (2 * h)
        for (let i = 0; i < w; i += step) {
          const endX = Math.min(w, i + step)
          p[u] = min[u] + (max[u] - min[u]) * (i + endX) / (2 * w)
          if (surface) {
            surface.set((i+endX-1)/(2*(w-1)), (j+endY-1)/(2*(h-1)))
            surface.n.toArray(normal)
            surface.p.addScaledVector(surface.n, 0.002).toArray(p)
          }
          let visibility = 0
          const rayCount = step > 1 ? 4 : rays.length
          for (let k = 0; k < rayCount; k++) {
            const r = rays[k * (16 / rayCount)]
            if (surface) {
              for (let t = 0; t < 3; t++) {
                ray[t] = surface.u.getComponent(t)*r[0]+surface.v.getComponent(t)*r[1]+normal[t]*r[2]
              }
            }
            visibility += trace(nearby, p, surface ? ray : r)
          }
          // 空間全体の拡散反射の近似。AOは間接成分にのみ適用する。
          const ambient = (0.17 + 0.83 * visibility / rayCount) * (1 + 0.25*Math.max(0,-normal[1]))
          rgb[0] = 0.31 * ambient
          rgb[1] = 0.29 * ambient
          rgb[2] = 0.255 * ambient
          const incidence = dot(sun) / 1000
          if (space.sun && incidence > 0 && surface) {
            if (trace(boxes, p, sun) === 1) {
              for (let k = 0; k < 3; k++) rgb[k] += space.sun.power[k] * incidence
            }
          } else if (space.sun && incidence > 0) {
            // 1テクセル内の4点で日射の被覆率を求め、細い窓枠の影を残す。
            const pu = p[u], pv = p[v]
            let direct = 0
            for (let k = 0; k < 4; k++) {
              p[u] = pu + (k - 1.5) * (endX - i) * (max[u] - min[u]) / (4 * w)
              p[v] = pv + (jitter[k] - 1.5) * (endY - j) * (max[v] - min[v]) / (4 * h)
              if (trace(boxes, p, sun) === 1) direct += incidence / 4
            }
            p[u] = pu
            p[v] = pv
            for (let k = 0; k < 3; k++) rgb[k] += space.sun.power[k] * direct
          }
          for (const lamp of lamps) {
            d[0] = lamp.position[0] - p[0]
            d[1] = lamp.position[1] - p[1]
            d[2] = lamp.position[2] - p[2]
            const facing = dot(d)
            if (facing <= 0 || (lamp.down && d[1] <= 0)) continue
            const dist2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
            const dist = Math.sqrt(dist2)
            let weight = facing / (dist * (1 + dist2))
            if (lamp.direction) {
              const dir = lamp.direction
              const cosine = -(dir[0] * d[0] + dir[1] * d[1] + dir[2] * d[2]) / dist
              if (cosine <= lamp.cut) continue
              const t = Math.min(1, (cosine - lamp.cut) / ((1 - lamp.cut) * 0.85))
              weight *= t * t * (3 - 2 * t)
            }
            if (trace(boxes, p, d) < 1) continue
            for (let k = 0; k < 3; k++) rgb[k] += weight * lamp.power[k]
          }
          for (let yy = j; yy < endY; yy++) {
            for (let xx = i; xx < endX; xx++) {
              const offset = 4 * ((y + yy) * size + x + xx)
              for (let k = 0; k < 3; k++) pixels[offset + k] = Math.min(255, Math.round(rgb[k] * 255 / range))
              pixels[offset + 3] = 255
            }
          }
          if (++work % 32 === 0) yield false
        }
      }
      if (step > 1) yield* smoothPreview(pixels, chart, step, size)
      dilate(pixels, chart, size)
      yield false
    }
    yield true
  }
}
