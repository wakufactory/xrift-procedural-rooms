import { transparentWindows } from '../../config.ts'
import type { Vec } from '../../compile/space.ts'
import { brass, glow, iron, trim, type Interior } from './interior.ts'

const warm: Vec = [9.2, 5.6, 2.8]
const cool: Vec = [4.2, 7.8, 10.5]

export function fixtures(room: Interior) {
  const { b, point, box, depth, height } = room
  const scale = depth/6.8
  const boost = (power: Vec, factor: number): Vec => power.map(v => v*factor) as Vec
  const ceilingGain = (height/3.6)**1.55 * Math.sqrt(scale)
  const lampY = (y: number) => Math.min(height-0.25,
    Math.max(2.26, y + (height-3.6)*(height < 3.6 ? 0.25 : 0.38)))
  function bulb(position: Vec, power: Vec) {
    b.space.lights.push({ kind:'point', position:point(position), power })
  }
  // position は電球の位置。コードの上端だけは、取付位置の高さを変えても天井に合わせる。
  function pendant(position: Vec, w: number, power: Vec) {
    const [x,y,z] = position
    const length = height-point(position)[1]-0.16
    if (length > 0) b.cylinder(point([x,y+0.16,z]), 0.014, length, iron)
    b.cylinder(point([x,y+0.1,z]), w*0.53, 0.12, brass, { top:w*0.29 })
    b.sphere(point([x,y+0.035,z]), [w/2,0.155,w/2], '#ffe6b0', glow)
    bulb(position,power)
  }
  function strip(base: Vec, size: Vec, color: string, power: Vec) {
    const [x,y,z] = base, [w,,d] = size
    box(base,size,color,glow)
    b.space.lights.push({kind:'strip',position:point([x,y-0.03,z]),
      span:w>d ? [w,0,0] : [0,0,d],power:boost(power,ceilingGain)})
  }
  // 照射先も器具と同じローカル座標で受け取る。
  function spot(position: Vec, target: Vec, power: Vec) {
    const [x,y,z] = position
    b.cylinder(point([x,y+0.02,z]),0.115,0.27,iron)
    b.disc(point([x,y+0.015,z]),0.093,-2,'#fff1d2','unlit')
    b.space.lights.push({kind:'spot',position:point(position),target:point(target),spread:0.49,power:boost(power,ceilingGain)})
  }
  return { ...room, bulb, strip, pendant, spot, lampY, scale, boost }
}

export const lighting = {
  daylight({ b, box, point, facing, depth, height, boost, scale }) {
    const windowHeight = height-0.9, back = -depth/2
    const [x,,z] = point([0,0,back-0.14])
    b.solid([x-2.7,0.45,z-0.02],[x+2.7,0.45+windowHeight,z+0.02],true,false)
    // 窓枠の奥に1枚だけ置く。窓枠・日射・窓の光源と衝突位置はそのまま。
    const pane = point([0,0,back-0.18])[2]
    b.face([x-2.7,0.45,pane],[x+2.7,0.45+windowHeight,pane],facing===1 ? 3 : -3,
      transparentWindows ? '#aaceda' : '#e5f4ff',transparentWindows ? 'glass' : 'unlit')
    for (let i=0; i<=4; i++) {
      const dx = -2.7+i*1.35
      box([dx,0.45,back-0.06],[0.08,windowHeight,0.2],iron,{collision:false})
      if (i<4) b.space.lights.push({kind:'window',position:point([dx+0.675,height/2,back-0.1]),
        power:boost([2.3,2.95,3.9],scale),span:[0,windowHeight-0.5,0]})
    }
    b.space.sun = {direction:[-0.38*facing,0.58,-facing],power:[2.5,2,1.45]}
  },
  pendant({ pendant, lampY, scale, boost }) {
    const y = lampY(2.47)
    pendant([0,y,0],0.82,boost([13,7,3.3],Math.min(1.25,(y/2.47)**1.55*Math.sqrt(scale))))
  },
  track({ box, spot, height, scale }) {
    const z = 0.86*scale
    box([0,height-0.07,z],[4.62,0.07,0.1],iron,trim)
    for (const x of [-1.95,0,1.95]) spot([x,height-0.36,z],[x*0.76,0.77,-1.46*scale],[18,14,10])
  },
  sunset({ b, box, point, depth, height, scale, boost }) {
    const panel = height-1.13
    box([0,0.56,-depth/2+0.06],[3.82,panel,0.08],'#ffd69d',glow)
    for (const x of [-1.25,0,1.25]) {
      b.space.lights.push({kind:'window',position:point([x,height/2-0.03,-depth/2+0.17]),
        span:[0,panel-0.17,0],power:boost([8,3.5,1.2],scale)})
    }
  },
  split({ box, bulb, scale, height, lampY, boost }) {
    const y = lampY(2.68), z = 0.89*scale
    for (const s of [-1,1]) {
      box([s*2.36,y-0.21,z],[0.42,0.43,0.42],s < 0 ? '#ff9879' : '#85d6ff',glow)
      box([s*2.36,y+0.22,z],[0.035,height-y-0.22,0.035],iron,trim)
      bulb([s*2.36,y,z],boost(s < 0 ? [15,2,1] : [1,5,15],scale))
    }
  },
  canopy({ strip, box, scale, height }) {
    strip([0,height-0.09,-0.35*scale],[3.95,0.09,2.35*scale],'#eefaff',[16,18,20])
    for (let i=-3; i<=3; i++) box([i*0.61,height-0.16,-0.35*scale],[0.067,0.07,2.36*scale],iron,trim)
  },
  sconces({ box, bulb, scale, boost }) {
    for (const s of [-1,1]) for (const z of [1.25*scale,-1.81*scale]) {
      box([s*3.37,1.51,z],[0.16,0.78,0.39],brass,trim)
      box([s*3.25,1.56,z],[0.09,0.68,0.28],'#ffe3b8',glow)
      bulb([s*3.17,1.9,z],boost([5.5,3.35,1.65],scale))
    }
  },
  parallel({ strip, scale, height }) {
    for (const x of [-1.54,1.54]) strip([x,height-0.09,-0.08*scale],[0.19,0.09,5.2*scale],'#c6ffff',cool)
  },
  cascade({ pendant, lampY, scale, boost }) {
    for (let i=-2; i<=2; i++) {
      const level = 2.44+Math.abs(i)*0.17, y = lampY(level)
      pendant([i*0.79,y,(-0.05-i*0.38)*scale],0.31,boost([3.1,2.4,1.47],Math.min(1.25,(y/level)**1.55*Math.sqrt(scale))))
    }
  },
  border({ strip, scale, height }) {
    for (const z of [2.28*scale,-2.28*scale]) strip([0,height-0.09,z],[5.32,0.09,0.12],'#ffe4bb',warm)
    for (const x of [-2.6,2.6]) strip([x,height-0.09,0],[0.12,0.09,4.56*scale-0.12],'#c1d7ff',[2,3.5,5])
  },
} satisfies Record<string, (kit: ReturnType<typeof fixtures>) => void>
