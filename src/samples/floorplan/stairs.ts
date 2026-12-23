import type { Ramp } from '../../compile/rooms.ts'
import type { Builder, Vec } from '../../compile/space.ts'
import { turn } from '../../compile/turn.ts'
import type { PlanRoom } from './tree.ts'
import type { BuildingTree, StairSpec } from './world.ts'
import { eps } from './shape.ts'

// 折返し階段。階段室の同じ壁に、下階と上階の開口を左右に分けて作る。
export function stairRoom(building: BuildingTree,s: StairSpec) {
  const from = building.children.find(f=>f.id===s.from), to = building.children.find(f=>f.id===s.to)
  if (!from || !to || to.position[1]<=from.position[1] || Math.abs(s.position[1]-from.position[1])>eps)
    throw Error('Invalid stair levels: '+s.id)
  const rise = to.position[1]-from.position[1]
  const t = from.wallThickness/2
  const yaw = {west:0,east:180,north:270,south:90}[s.side]
  const length = s.size[yaw%180===0 ? 0 : 1]-2*t
  const width = s.size[yaw%180===0 ? 1 : 0]-2*t
  const lane = (width-0.16)/2
  const apron = 0.9, landing = 1.6, run = length-apron-landing
  if (lane<1.15 || run<rise || rise<2.45) throw Error('Stair shaft too small or steep: '+s.id)
  const node: PlanRoom = {
    kind:'room',id:s.id,position:s.position,size:s.size,height:rise+2.95,wall:'#d9e1dc',children:[],
    openings:[0,rise].map((bottom,i)=>({
      side:s.side,kind:'door',bottom,height:2.24,width:Math.min(lane-0.12,1.6),
      offset:(i?1:-1)*(lane+0.16)/2*(yaw===180||yaw===270?-1:1),
    })),
  }
  // 進行方向を+Xとして作図。階段の向きと建物の回転はそれぞれ一度だけ適用する。
  function build(b: Builder): Ramp[] {
    const ramps: Ramp[] = []
    const pos = (u:number,y:number,v:number) => turn([u-length/2,y,v-width/2],yaw)
    function block(a:Vec,c:Vec,color:string,collision=true) {
      b.block(a.map((v,i)=>Math.min(v,c[i])) as Vec,a.map((v,i)=>Math.max(v,c[i])) as Vec,
        color,{collision})
    }
    // 踊り場と上階入口の床。下階の入口は階段室の床を使う。
    const end = apron+run
    block(pos(end,rise/2-0.16,0),pos(length,rise/2,width),'#b19a80')
    block(pos(0,rise-0.16,width-lane),pos(apron,rise,width),'#b19a80')
    block(pos(0,0,lane),pos(end,rise+1.2,width-lane),'#53716c')
    const count = Math.ceil(rise/0.36)
    for (const upper of [false,true]) {
      const v = upper ? width-lane : 0
      const start = upper ? end : apron, dir = upper ? -1 : 1
      const base = upper ? rise/2 : 0
      const x = (i:number) => start+dir*run*i/count
      const y = (i:number) => base+rise*i/(2*count)
      for (let i=0;i<count;i++) {
        const a = pos(x(i),y(i),v), c = pos(x(i+1),y(i+1),v+lane)
        const axis = yaw%180===0 ? 0 : 2
        const normal = (a[axis]<c[axis] ? -1 : 1)
        b.block(a.map((n,j)=>Math.min(n,c[j])) as Vec,a.map((n,j)=>Math.max(n,c[j])) as Vec,
          '#bd946b',{collision:false,sides:[2,axis===0 ? normal : normal===1 ? 3 : -3]})
      }
      const angle = Math.atan(dir*rise/(2*run)), half = 0.08
      ramps.push({position:pos(apron+run/2+half*Math.sin(angle),base+rise/4-half*Math.cos(angle),v+lane/2),
        angle,yaw:yaw*Math.PI/180,halfExtents:[Math.hypot(run,rise/2)/2,half,lane/2]})
      for (const ratio of [0.25,0.75]) b.space.lights.push({kind:'point',
        position:pos(x(count*ratio),y(count*ratio)+2.1,v+lane/2),power:[6,5,3.3]})
    }
    b.space.lights.push({kind:'point',position:pos(end+0.8,rise/2+2.1,width/2),power:[5,5,4]})
    return ramps
  }
  return {node,from,to,build}
}
