import { segments, type Surface } from './surfaces.ts'
import { splitWallSegments, type OpeningSpec } from './walls.ts'

export type Vec = [number, number, number]
export type Box = { min: Vec, max: Vec }
export type Blocker = Box & { shape?: 'sphere' | { bottom: number, top: number } }
export type Normal = 1 | -1 | 2 | -2 | 3 | -3
export type Finish = 'plaster' | 'stone' | 'print' | 'unlit' | 'glass'
export type Face = Box & { color: string, finish: Finish } & (
  { normal: Normal, surface?: never, flexibleDensity?: boolean } | { surface: Surface, normal?: never }
)
export type Detail = { finish?: Finish, collision?: boolean, shadow?: boolean }
const difference = (a: Vec, b: Vec) => a.map((v,i) => v-b[i]) as Vec
export type Emitter = {
  kind: 'window' | 'point' | 'spot' | 'strip'
  position: Vec
  power: Vec
  target?: Vec
  spread?: number
  span?: Vec
}
// 案内文字はベイク用の面から分離し、区画と一緒に表示する。yawはラジアン。
export type Sign = { text: string, position: Vec, yaw: number, fontSize: number, color: string }
export type Space = { signs: Sign[], faces: Face[], colliders: Box[], blockers: Blocker[], lights: Emitter[], sun?: { direction: Vec, power: Vec } }

// 符号付き法線から、面内の2軸を決める。ベイクと描画で共有する。
export function axes(normal: Normal) {
  const n = Math.abs(normal) - 1
  return { n, u: (n + 1) % 3, v: (n + 2) % 3, sign: Math.sign(normal) }
}

/**
 * 1区画分の形状・当たり判定・ベイク入力を space に蓄積する。
 * 各メソッドは同じ space に追記する。座標は [X, Y, Z]、Y が上、単位は m。
 * @see docs/builder.md の Builder リファレンス
 */
export class Builder {
  space: Space = { signs: [], faces: [], colliders: [], blockers: [], lights: [] }

  /**
   * 箱の指定した側に表示用の矩形を1枚追加する。衝突や遮蔽の箱は作らない。
   * @param normal ±1 は ±X、±2 は ±Y、±3 は ±Z。正なら max 側、負なら min 側。
   * @param finish 仕上げごとに描画をまとめる。unlit と glass はライトマップを使わない。
   */
  face(min: Vec, max: Vec, normal: Normal, color: string, finish: Finish = 'plaster') {
    this.space.faces.push({ min, max, normal, color, finish })
  }

  /**
   * 表示面を増やさずに箱を登録する。各フラグは独立して指定できる。
   * @param collision 歩行用の colliders に追加する。窓ガラスなどに使う。
   * @param shadow 直射光の影と AO 用の blockers に追加する。
   */
  solid(min: Vec, max: Vec, collision = true, shadow = true) {
    if (collision) this.space.colliders.push({ min, max })
    if (shadow) this.space.blockers.push({ min, max })
  }

  /** solid と face を組み合わせた直方体。sides を省略すると6面すべてを描く。 */
  block(min: Vec, max: Vec, color: string, options: {
    collision?: boolean, shadow?: boolean, finish?: Finish, sides?: Normal[]
  } = {}) {
    this.solid(min, max, options.collision, options.shadow)
    for (const side of options.sides ?? [1, -1, 2, -2, 3, -3] as Normal[]) {
      this.face(min, max, side, color, options.finish)
    }
  }

  // 曲面の衝突には外接箱、影とAOには曲面の交差判定を使う。
  // 小物は明示したものだけを物理・遮蔽に登録する。
  sphere(center: Vec, radius: number | Vec, color: string, options: Detail = {}) {
    const r: Vec = typeof radius === 'number' ? [radius,radius,radius] : radius
    if (!(Math.min(...r) > 0)) throw new Error('Invalid sphere radius')
    const extent = (scale: number) => center.map((c,i) => c + scale*r[i]) as Vec
    const min = extent(-1), max = extent(1)
    this.space.faces.push({ min, max, color, finish: options.finish ?? 'plaster',
      surface: { kind: 'sphere', center, radii: r, segments: segments(Math.max(...r)) } })
    if (options.collision) this.solid(min,max,true,false)
    if (options.shadow) this.space.blockers.push({ min,max,shape: 'sphere' })
  }

  cylinder(base: Vec, radius: number, height: number, color: string,
    options: Detail & { top?: number } = {}) {
    const top = options.top ?? radius
    if (!(Math.min(top,radius,height) > 0)) throw new Error('Invalid cylinder size')
    const [x,y,z] = base, r = Math.max(radius,top)
    const min: Vec = [x-r,y,z-r], max: Vec = [x+r,y+height,z+r]
    this.space.faces.push({ min, max, color, finish: options.finish ?? 'plaster',
      surface: { kind: 'cylinder', base, bottom: radius, top, height, segments: segments(r) } })
    this.disc(base, radius, -2, color, options.finish, segments(r))
    this.disc([x,y+height,z], top, 2, color, options.finish, segments(r))
    if (options.collision) this.solid(min,max,true,false)
    if (options.shadow) this.space.blockers.push({ min,max,shape: {bottom: radius,top} })
  }

  disc(center: Vec, radius: number, normal: Normal, color: string, finish: Finish = 'plaster',
    count = segments(radius)) {
    if (!(radius > 0 && Number.isInteger(count) && count >= 3)) throw new Error('Invalid disc')
    const {u,v,sign} = axes(normal)
    const min: Vec = [...center], max: Vec = [...center]
    const a: Vec = [0,0,0], b: Vec = [0,0,0]
    for (const k of [u,v]) {
      min[k] -= radius
      max[k] += radius
    }
    a[u] = radius*2
    b[v] = sign*radius*2
    const origin: Vec = [...min]
    if (sign < 0) origin[v] = max[v]
    this.space.faces.push({ min, max, color, finish, surface: { kind: 'disc', origin, a, b, segments: count } })
  }

  triangle(origin: Vec, p: Vec, q: Vec, color: string, finish: Finish = 'plaster') {
    const a = difference(p, origin), b = difference(q, origin)
    const cross = a.map((_,i) => a[(i+1)%3]*b[(i+2)%3] - a[(i+2)%3]*b[(i+1)%3])
    if (!(Math.hypot(...cross) > 1e-9)) throw new Error('Degenerate triangle')
    const min = origin.map((v,i) => Math.min(v,p[i],q[i])) as Vec
    const max = origin.map((v,i) => Math.max(v,p[i],q[i])) as Vec
    this.space.faces.push({ min, max, color, finish, surface: { kind: 'triangle', origin, a, b } })
  }

  /**
   * 床から立ち上がる既定厚さ0.2 mの壁を作り、開口を避けて表示・衝突・遮蔽を分割する。
   * @param axis 壁に垂直な軸。x なら Z 方向に、z なら X 方向に壁を延ばす。
   * @param at 壁の厚みの中心座標。表裏の位置は at ± thickness/2。
   * @param start 壁に沿った範囲の最小値。
   * @param end 壁に沿った範囲の最大値。
   * @param height Y=0 からの壁の高さ。
   * @param sides 描画する壁面の法線。開口の左右・上・窓台の面は別途追加する。
   * @param color 壁面と開口の内側に使う色。
   * @param holes offset は壁中央から開口中央への変位。bottom を省略すると床まで開く。
   */
  wall(axis: 'x' | 'z', at: number, start: number, end: number, height: number,
    sides: Normal[], color: string, holes: OpeningSpec[] = [], thickness = 0.2) {
    const half = thickness/2
    const center = (start + end) / 2
    const point = (along: number, y: number, depth: number): Vec =>
      axis === 'x' ? [at + depth, y, along] : [along, y, at + depth]
    for (const s of splitWallSegments(end - start, height, holes)) {
      this.block(point(center + s.start, s.bottom, -half), point(center + s.end, s.top, half),
        color, { sides })
    }
    for (const h of holes) {
      const left = center + h.offset - h.width / 2
      const right = left + h.width
      const low = h.bottom ?? 0
      const high = low + h.height
      this.face(point(left, low, -half), point(left, high, half), axis === 'x' ? 3 : 1, color)
      this.face(point(right, low, -half), point(right, high, half), axis === 'x' ? -3 : -1, color)
      this.face(point(left, high, -half), point(right, high, half), -2, color)
      if (low > 0) this.face(point(left, low, -half), point(right, low, half), 2, color)
    }
  }
}
