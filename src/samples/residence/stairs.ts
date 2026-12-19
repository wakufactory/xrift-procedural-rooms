import { Builder, type Normal, type Vec } from '../../compile/space.ts'
import type { Floor, Ramp, Room } from '../../compile/rooms.ts'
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
  function line(u: number, y: number, w: number, h: number) {
    const at = x-side*0.009, p = center+side*u
    hall.face([at,y-h/2,p-w/2],[at,y+h/2,p+w/2],normal,'#fff4ce','unlit')
  }
  const dir = up ? 1 : -1
  line(-0.4,1.6,0.055,0.46)
  for (let i=0;i<8;i++) line(-0.4,1.6+dir*(0.11+i*0.03),0.4-i*0.048,0.031)
  const digit = level + (up ? 2 : 0)
  for (const seg of ['','bc','abdeg','abcdg','bcfg'][digit]) {
    const j = 'agd'.indexOf(seg)
    if (j >= 0) line(0.08,1.87-j*0.27,0.29,0.045)
    else line(0.08+('bc'.includes(seg)?0.13:-0.13),'bf'.includes(seg)?1.735:1.465,0.045,0.23)
  }
  line(0.37,1.6,0.045,0.58)
  line(0.5,1.87,0.26,0.045)
  line(0.49,1.61,0.24,0.045)
}

export function connectStairs(floor: Floor, level: number, hall: Room, id: string, cached?: Room) {
  const side = level%2 ? -1 : 1
  const entrance = side > 0 ? hall.bounds.max[0] : hall.bounds.min[0]
  const base = level*storeyHeight
  const x = (d: number) => entrance+side*d
  const top = base+storeyHeight, mid = base+rise, roof = top+hallHeight
  const bounds = { min: [Math.min(x(0),x(end)),base,0] as Vec, max: [Math.max(x(0),x(end)),roof,3.6] as Vec }
  floor.portals.push(
    {from:hall.id,to:id,axis:0,sign:side,min:[entrance,base,0],max:[entrance,base+hallHeight,width]},
    {from:id,to:'hall-'+(level*2+3),axis:0,sign:side > 0 ? -1 : 1,
      min:[entrance,top,far],max:[entrance,roof,3.6]},
  )
  // 箱の上面の両端を踊り場と床に合わせる。中心は法線と逆向きに半厚分ずらす。
  function ramp(start: number, finish: number, y: number, z: number): Ramp {
    const angle = Math.atan(rise/(x(finish)-x(start))), half = 0.085
    return { position:[x((start+finish)/2)+half*Math.sin(angle),y+rise/2-half*Math.cos(angle),z+width/2],
      halfExtents:[Math.hypot(run,rise)/2,half,width/2], angle }
  }
  floor.ramps!.push(ramp(apron,turn,base,0),ramp(turn,apron,mid,far))
  const room = cached ?? {id,bounds,space:build()}
  floor.rooms.push(room)
  floor.colliders.push(...room.space.colliders)
  return room

  function build() {
    const b = new Builder()
    const into = side as Normal, back = -side as Normal
    function block(d0: number, d1: number, y0: number, y1: number, z0: number, z1: number,
      sides: Normal[], color = ivory, collision = true, stone = false) {
      b.block([Math.min(x(d0),x(d1)),y0,z0],[Math.max(x(d0),x(d1)),y1,z1],color,
        { sides, collision, finish: stone ? 'stone' : 'plaster' })
    }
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
