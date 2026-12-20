import { Builder, type Box, type Normal } from '../../compile/space.ts'
import type { Portal, Ramp, Room } from '../../compile/rooms.ts'
import { hallHeight, ivory } from './interior.ts'

// 高さ8mの部屋と上下のスラブ各20cmを確保。階段室は廊下の外側に置く。
export const storeyHeight = 8.4
const rise = storeyHeight/2, steps = 24, run = steps*0.42
const apron = 0.8, turn = apron+run, end = turn+2.2
const width = 1.7, far = 3.6-width

// 入口の塞がった半分に行き先の階数と矢印を表示。廊下側に含めて開口外でも残す。
export function stairEntrance(hall: Builder, x: number, side: 1 | -1, level: number, up: boolean) {
  const z = up ? width : 0
  const normal = -side as Normal
  const center = z+far/2
  const color = up ? '#24605e' : '#974d35'
  hall.block([Math.min(x,x+side*0.15),0,z],[Math.max(x,x+side*0.15),hallHeight,z+far],
    color,{sides:[normal]})
  const destination = level + (up ? 2 : 0)
  hall.space.signs.push({
    text: (up ? '↑ ' : '↓ ') + destination + 'F', position: [x-side*0.009,1.6,center],
    yaw: -side*Math.PI/2, fontSize: 0.54, color: '#fff4ce',
  })
}

export function stairBounds(level: number): Box {
  return {min:[level%2 ? -end : 0,0,0],max:[level%2 ? 0 : end,storeyHeight+hallHeight,3.6]}
}

export function connectStairs(level: number, lower: boolean, upper: boolean, cached?: Room) {
  const id = 'stairs-'+(level+1)
  const side = level%2 ? -1 : 1
  const base = 0
  const x = (d: number) => side*d
  const top = storeyHeight, mid = rise, roof = top+hallHeight
  const bounds = stairBounds(level)
  const portals: Portal[] = []
  if (lower) portals.push({from:'hall-'+(level*2+2),to:id,axis:0,sign:side,min:[0,base,0],max:[0,hallHeight,width]})
  if (upper) portals.push({from:id,to:'hall-'+(level*2+3),axis:0,sign:side > 0 ? -1 : 1,
    min:[0,top,far],max:[0,roof,3.6]})
  // 箱の上面の両端を踊り場と床に合わせる。中心は法線と逆向きに半厚分ずらす。
  function ramp(start: number, finish: number, y: number, z: number): Ramp {
    const angle = Math.atan(rise/(x(finish)-x(start))), half = 0.085
    return { position:[x((start+finish)/2)+half*Math.sin(angle),y+rise/2-half*Math.cos(angle),z+width/2],
      halfExtents:[Math.hypot(run,rise)/2,half,width/2], angle }
  }
  const ramps = [ramp(apron,turn,base,0),ramp(turn,apron,mid,far)]
  const room = cached ?? {id,bounds,space:build()}
  return {room,ramps,portals}

  function build() {
    const b = new Builder()
    const into = side as Normal, back = -side as Normal
    function block(d0: number, d1: number, y0: number, y1: number, z0: number, z1: number,
      sides: Normal[], color = ivory, collision = true, stone = false) {
      b.block([Math.min(x(d0),x(d1)),y0,z0],[Math.max(x(d0),x(d1)),y1,z1],color,
        { sides, collision, finish: stone ? 'stone' : 'plaster' })
    }
    if (!lower) block(-0.15,0,base,hallHeight,0,width,[into])
    if (!upper) block(-0.15,0,top,roof,far,3.6,[into])
    block(0,end,base,roof,-0.15,0,[3])
    block(0,end,base,roof,3.6,3.75,[-3])
    block(end,end+0.15,base,roof,0,3.6,[back],'#477578')
    block(0,end,roof,roof+0.15,0,3.6,[-2])
    block(0,turn,base,roof,width,far,[3,-3,into],'#cdbca2')
    block(0,0.15,base+hallHeight,roof,0,width,[into,-2])
    block(0,0.15,base,top,far,3.6,[into])
    block(0,apron,base-0.2,base,0,width,[2],'#cec6b7',true,true)
    block(0,apron,top-0.2,top,far,3.6,[2],'#cec6b7',true,true)
    block(turn,end,mid-0.2,mid,0,3.6,[2],'#d6cbbb',true,true)

    for (const upper of [false,true]) {
      const z = upper ? far : 0
      const y = upper ? mid : base
      const d = (i: number) => (upper ? turn : apron)+(upper ? -1 : 1)*run*i/steps
      for (let i=0;i<steps;i++) {
        const h = y+rise*(i+1)/steps
        // 1段につき踏面と蹴込みだけを描く。各段はAOと影を落とす。
        const prev = y+rise*i/steps
        block(d(i),d(i+1),prev,h,z,z+width,[2,upper ? into : back],'#c09065',false)
        const edge = x(d(i)+ (upper ? -0.035 : 0.035))
        b.face([edge-0.014,h+0.002,z],[edge+0.014,h+0.002,z+width],2,'#fce3a7','unlit')
      }
      for (let i=0;i<4;i++) {
        const t = (i+0.5)/4, h = y+rise*t+1.55, cx = x(d(steps*t))
        const at = upper ? 3.59 : 0.01
        b.face([cx-0.38,h-0.05,at],[cx+0.38,h+0.05,at],upper ? -3 : 3,'#fff4d8','unlit')
        b.space.lights.push({kind:'point',position:[cx,h,upper ? 3.22 : 0.38],power:[3.7,3.1,2.4]})
      }
    }
    const lit = x(end-0.01)
    b.face([lit,mid+2.3,0.35],[lit,mid+2.43,3.25],back,'#fff5dc','unlit')
    b.space.lights.push({kind:'strip',position:[x(end-0.5),mid+2.25,1.8],span:[0,0,2.6],power:[8,7,6]})
    for (const f of b.space.faces) if (!f.surface && f.normal !== 2) f.flexibleDensity = true
    return b.space
  }
}
