import type { Vec } from '../../compile/space.ts'
import { brass, glow, iron, trim, type Interior } from './interior.ts'

const warm: Vec = [9.2, 5.6, 2.8]
const cool: Vec = [4.2, 7.8, 10.5]

export function fixtures(room: Interior, wall: string, window: boolean, detailed: boolean) {
  const { b, center, side, point, box, depth, height } = room
  const scale = depth/6.8
  const windowHeight = height-0.9
  const boost = (power: Vec, factor: number): Vec => power.map(v => v*factor) as Vec
  // 高い天井から床までの距離と、光を配る床面積に合わせて光量を調整。
  const ceilingGain = (height/3.6)**1.55 * Math.sqrt(scale)
  const lampY = (y: number) => Math.min(height-0.25,
    Math.max(2.26, y + (height-3.6)*(height < 3.6 ? 0.25 : 0.38)))
  b.wall('z', point(0, depth+0.1, 0)[2], center-3.55, center+3.55, height,
    [side < 0 ? 3 : -3], wall, window ? [{ offset: 0, width: 5.4, bottom: 0.45, height: windowHeight }] : [])

  function bulb(x: number, z: number, y: number, power: Vec) {
    b.space.lights.push({ kind: 'point', position: point(x, z, y), power })
  }
  function pendant(x: number, at: number, level: number, w: number, watts: Vec) {
    const z = at*scale, y = lampY(level)
    // 吊り灯と側壁の距離は天井が高くても同じ。壁が白く飛ばないようにする。
    const power = boost(watts, Math.min(1.25, (y/level)**1.55*Math.sqrt(scale)))
    if (detailed) {
      b.cylinder(point(x,z,y+0.16), 0.014, height-y-0.16, iron)
      b.cylinder(point(x,z,y+0.1), w*0.53, 0.12, brass, { top: w*0.29 })
      b.sphere(point(x,z,y+0.035), [w/2,0.155,w/2], '#ffe6b0', glow)
      bulb(x,z,y,power)
      return
    }
    box(x, z, y+0.16, 0.035, 0.035, height-y-0.16, iron, trim)
    box(x, z, y+0.11, w+0.06, w+0.06, 0.07, brass, trim)
    box(x, z, y-0.11, w, w, 0.22, '#ffe6b0', glow)
    bulb(x, z, y, power)
  }
  function strip(x: number, z: number, w: number, d: number, color: string, power: Vec) {
    box(x, z, height-0.09, w, d, 0.09, color, glow)
    b.space.lights.push({ kind: 'strip', position: point(x, z, height-0.12), span: w > d ? [w, 0, 0] : [0, 0, d], power: boost(power,ceilingGain) })
  }
  function spot(x: number, z: number, target: Vec, power: Vec) {
    if (detailed) {
      b.cylinder(point(x,z,height-0.34), 0.115, 0.27, iron)
      b.disc(point(x,z,height-0.345), 0.093, -2, '#fff1d2', 'unlit')
    } else {
      box(x, z, height-0.33, 0.2, 0.2, 0.26, iron, trim)
      box(x, z, height-0.35, 0.16, 0.16, 0.02, '#fff1d2', glow)
    }
    b.space.lights.push({ kind: 'spot', position: point(x, z, height-0.36), target, spread: 0.49, power: boost(power,ceilingGain) })
  }
  return { ...room, bulb, strip, pendant, spot, lampY, scale, windowHeight, boost }
}

export const lighting = {
  daylight({ b, box, point, side, depth, windowHeight, boost, scale }) {
    // 窓のガラスは衝突のみ。窓枠は直射光も遮る。
    const [x, , z] = point(0, depth+0.14, 0)
    b.solid([x-2.7, 0.45, z-0.02], [x+2.7, 0.45+windowHeight, z+0.02], true, false)
    box(0, depth+0.18, 0.45, 5.4, 0.02, windowHeight, '#e5f4ff', glow)
    for (let i = 0; i <= 4; i++) {
      const dx = -2.7 + i*1.35
      box(dx, depth+0.06, 0.45, 0.08, 0.2, windowHeight, iron, { collision: false })
      if (i < 4) b.space.lights.push({ kind: 'window', position: point(dx+0.675, depth+0.1, 0.45+windowHeight/2),
        power: boost([2.3, 2.95, 3.9],scale), span: [0, windowHeight-0.5, 0] })
    }
    b.space.sun = { direction: [0.38*side, 0.58, side], power: [2.5, 2, 1.45] }
  },
  pendant({ pendant }) {
    pendant(0, 3.34, 2.47, 0.82, [13, 7, 3.3])
  },
  track({ box, point, spot, height, scale }) {
    box(0, 2.54*scale, height-0.07, 4.62, 0.1, 0.07, iron, trim)
    for (const x of [-1.95, 0, 1.95]) spot(x, 2.54*scale, point(x*0.76, 4.86*scale, 0.77), [18, 14, 10])
  },
  sunset({ b, box, point, depth, height, scale, boost }) {
    const panel = height-1.13
    box(0, depth-0.06, 0.56, 3.82, 0.08, panel, '#ffd69d', glow)
    for (const x of [-1.25, 0, 1.25]) {
      b.space.lights.push({ kind: 'window', position: point(x, depth-0.17, height/2-0.03), span: [0, panel-0.17, 0], power: boost([8, 3.5, 1.2],scale) })
    }
  },
  split({ box, bulb, scale, height, lampY, boost }) {
    const y = lampY(2.68), z = 2.51*scale
    for (const s of [-1, 1]) {
      box(s*2.36, z, y-0.21, 0.42, 0.42, 0.43, s < 0 ? '#ff9879' : '#85d6ff', glow)
      box(s*2.36, z, y+0.22, 0.035, 0.035, height-y-0.22, iron, trim)
      bulb(s*2.36, z, y, boost(s < 0 ? [15, 2, 1] : [1, 5, 15],scale))
    }
  },
  canopy({ strip, box, scale, height }) {
    strip(0, 3.75*scale, 3.95, 2.35*scale, '#eefaff', [16, 18, 20])
    for (let i = -3; i <= 3; i++) box(i*0.61, 3.75*scale, height-0.16, 0.067, 2.36*scale, 0.07, iron, trim)
  },
  sconces({ box, bulb, scale, boost }) {
    for (const s of [-1, 1]) for (const d of [2.15*scale, 5.21*scale]) {
      box(s*3.37, d, 1.51, 0.16, 0.39, 0.78, brass, trim)
      box(s*3.25, d, 1.56, 0.09, 0.28, 0.68, '#ffe3b8', glow)
      bulb(s*3.17, d, 1.9, boost([5.5, 3.35, 1.65],scale))
    }
  },
  parallel({ strip, scale }) {
    for (const x of [-1.54, 1.54]) strip(x, 3.48*scale, 0.19, 5.2*scale, '#c6ffff', cool)
  },
  cascade({ pendant }) {
    for (let i = -2; i <= 2; i++) pendant(i*0.79, 3.45+i*0.38, 2.44+0.17*Math.abs(i), 0.31, [3.1, 2.4, 1.47])
  },
  border({ strip, scale }) {
    for (const z of [1.12*scale, 5.68*scale]) strip(0, z, 5.32, 0.12, '#ffe4bb', warm)
    for (const x of [-2.6, 2.6]) strip(x, 3.4*scale, 0.12, 4.56*scale-0.12, '#c1d7ff', [2, 3.5, 5])
  },
} satisfies Record<string, (kit: ReturnType<typeof fixtures>) => void>
