import { Vector3 } from 'three'
import type { Vec } from './space.ts'

type Round = { segments: number }
export type Surface =
  | ({ kind: 'sphere', center: Vec, radii: Vec } & Round)
  | ({ kind: 'cylinder', base: Vec, bottom: number, top: number, height: number } & Round)
  | ({ kind: 'disc', origin: Vec, a: Vec, b: Vec } & Round)
  | { kind: 'triangle', origin: Vec, a: Vec, b: Vec }

export function segments(radius: number) {
  return radius < 0.055 ? 8 : radius < 0.16 ? 12 : radius < 0.3 ? 16 : 20
}

// 小物は低密度で展開し、周方向の両端は同じ点をサンプリングする。
export function surfaceSize(s: Surface, density: number): [number, number] {
  const pixels = (m: number) => Math.max(3, 1 + Math.ceil(m * density * 0.55))
  if (s.kind === 'sphere') {
    return [s.segments+1, Math.max(7, s.segments/2+1)]
  }
  if (s.kind === 'cylinder') return [s.segments+1, pixels(s.height)]
  return [pixels(Math.hypot(...s.a)), pixels(Math.hypot(...s.b))]
}

// 描画頂点とCPUベイクで同じパラメータ表示を使う。GPU側の対応はgpuShader.ts。
export function sampler(s: Surface) {
  const p = new Vector3(), n = new Vector3(), u = new Vector3(), v = new Vector3()
  if (s.kind === 'triangle' || s.kind === 'disc') {
    u.fromArray(s.a).normalize()
    n.crossVectors(u, v.fromArray(s.b)).normalize()
    v.crossVectors(n, u)
  }
  function set(a: number, b: number) {
    if (s.kind === 'triangle' || s.kind === 'disc') {
      // 斜辺の外側にある画素にも辺の色をにじませる。
      const scale = s.kind === 'triangle' ? 1 / Math.max(1, a+b) : 1
      for (let i = 0; i < 3; i++) p.setComponent(i, s.origin[i]+scale*(a*s.a[i]+b*s.b[i]))
      return
    }
    const angle = (a === 1 ? 0 : a)*Math.PI*2
    const x = Math.sin(angle), z = Math.cos(angle)
    u.set(z, 0, -x)
    if (s.kind === 'sphere') {
      const latitude = (b-0.5)*Math.PI, r = b === 0 || b === 1 ? 0 : Math.cos(latitude)
      const [rx, ry, rz] = s.radii
      const y = Math.sin(latitude)
      p.set(s.center[0]+rx*r*x, s.center[1]+ry*y, s.center[2]+rz*r*z)
      n.set(r*x/rx, y/ry, r*z/rz).normalize()
      u.set(rx*z, 0, -rz*x).normalize()
      if (!r) u.set(1, 0, 0)
    } else {
      const radius = s.bottom+(s.top-s.bottom)*b
      p.set(s.base[0]+radius*x, s.base[1]+s.height*b, s.base[2]+radius*z)
      n.set(x, (s.bottom-s.top)/s.height, z).normalize()
    }
    v.crossVectors(n, u)
  }
  return { p, n, u, v, set }
}

// 各面の頂点を既存バッチに直接追加する。極点で面積ゼロになる三角形は作らない。
export function tessellate(s: Surface, vertex: (p: Vector3, a: number, b: number) => void,
  index: (a: number, b: number, c: number) => void) {
  const sample = sampler(s)
  function emit(a: number, b: number) {
    sample.set(a,b)
    vertex(sample.p,a,b)
  }
  if (s.kind === 'triangle') {
    emit(0,0)
    emit(1,0)
    emit(0,1)
    index(0,1,2)
  } else if (s.kind === 'disc') {
    emit(0.5,0.5)
    for (let i = 0; i < s.segments; i++) {
      const angle = i*2*Math.PI/s.segments
      emit(0.5+0.5*Math.cos(angle), 0.5+0.5*Math.sin(angle))
      index(0, i+1, (i+1)%s.segments+1)
    }
  } else {
    const w = s.segments, h = s.kind === 'sphere' ? w/2 : 1
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
      emit(i/w, j/h)
      if (j === h || i === w) continue
      const k = j*(w+1)+i
      if (s.kind !== 'sphere' || j > 0) index(k, k+1, k+w+1)
      if (s.kind !== 'sphere' || j < h-1) index(k+1, k+w+2, k+w+1)
    }
  }
}
