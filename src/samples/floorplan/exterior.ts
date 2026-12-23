import type { Exterior, Portal, Room } from '../../compile/rooms.ts'
import { add, shiftSpace } from '../../compile/scene.ts'
import { Builder, type Box, type Normal } from '../../compile/space.ts'
import { splitWallSegments } from '../../compile/walls.ts'
import { turnSpace } from '../../compile/turn.ts'
import { box, eps, flat, point, subtractRects } from './shape.ts'
import type { Part } from './parts.ts'
import type { WorldTree } from './world.ts'

// 建物を囲む矩形から各室の床をくり抜く。同じ分割を地面と歩行用の箱に使う。
function ground(b: Builder, scene: WorldTree, rooms: Room[]) {
  const y = scene.position[1]
  const min = (axis: number) => Math.min(...rooms.map(r=>r.bounds.min[axis]))
  const max = (axis: number) => Math.max(...rooms.map(r=>r.bounds.max[axis]))
  let cx = (min(0)+max(0))/2, cz = (min(2)+max(2))/2
  let w = max(0)-min(0), d = max(2)-min(2)
  function surround(margin: number, holes: Box[], paved: boolean): Box {
    const width = w+2*margin, depth = d+2*margin, z0 = cz-depth/2
    // 壁分割の横軸をX、縦軸をZとして再利用する。
    const parts = splitWallSegments(width,depth,holes.map(({min,max})=>({
      offset:(min[0]+max[0])/2-cx, width:max[0]-min[0], bottom:min[2]-z0, height:max[2]-min[2],
    })))
    for (const {start,end,bottom,top} of parts) {
      const x = cx+start, z = z0+bottom
      b.face([x,y,z],[cx+end,y,z0+top],2,paved ? '#c6bcab' : '#8caa78',paved ? 'stone' : 'unlit')
      b.solid([x,y-0.15,z],[cx+end,y,z0+top],true,false)
    }
    return {min:[cx-width/2,y,z0],max:[cx+width/2,y,z0+depth]}
  }
  let holes = rooms.filter(r=>Math.abs(r.bounds.min[1]-y)<eps).flatMap(r=>r.areas ?? [r.bounds])
  if (scene.ground) {
    const [width,depth] = scene.ground.size
    cx = scene.position[0]
    cz = scene.position[2]
    if (min(0)<cx-width/2+1 || max(0)>cx+width/2-1 || min(2)<cz-depth/2+1 || max(2)>cz+depth/2-1)
      throw Error('Building outside ground')
    w = width
    d = depth
  } else holes = [surround(3,holes,true)]
  // 地面の端から歩いて落ちないように、外周を生け垣の箱で囲む。
  const {min:[x0,,z0],max:[x1,,z1]} = surround(scene.ground ? 0 : 100,holes,false)
  const hedge = { finish:'unlit', shadow:false } as const
  for (const x of [x0,x1-0.5]) b.block([x,y,z0],[x+0.5,y+1.6,z1],'#507252',hedge)
  for (const z of [z0,z1-0.5]) b.block([x0+0.5,y,z],[x1-0.5,y+1.6,z+0.5],'#577c56',hedge)
}

// 建物ローカルで屋根と外壁を作り、最後にワールド座標に変換する。
export function shell(parts:Part[],origin:import('../../compile/space.ts').Vec,rotation:number) {
  const b = new Builder()
  const inside = new Builder()
  for (const r of parts) {
    const {node,position:p,slab} = r
    const y = p[1], top = y+node.height+slab
    const above = parts.filter(o=>o!==r && o.position[1]>=top-eps && o.position[1]-o.slab<=top+eps)
    const below = parts.filter(o=>o!==r && o.position[1]+o.node.height+o.slab>=y-slab-eps && o.position[1]+o.node.height<=y+eps)
    for (const a of subtractRects(r.plates.map(flat),above.flatMap(o=>o.plates.map(flat)))) {
      const roof = box(a,top,top)
      b.face(roof.min,roof.max,2,'#aaa99d','unlit')
    }
    if (y>eps) for (const a of subtractRects(r.plates.map(flat),below.flatMap(o=>o.plates.map(flat)))) {
      const soffit = box(a,y-slab,y-slab)
      b.face(soffit.min,soffit.max,-2,'#bbb5a6','unlit')
    }
    for (const e of r.walls) {
      const {axis,along,sign,line,start,end,side} = e
      const normal: Normal = axis===0 ? sign : sign>0 ? 3 : -3
      const at = (u:number,h:number) => add(p,point(e,u,h))
      const mid = (start+end)/2, base = y>eps ? -slab : 0
      const cuts = e.cuts.map(h=>({...h,offset:h.offset-mid,bottom:(h.bottom??0)-base}))
      const hidden = parts.flatMap(o=>o.walls.flatMap(v=>{
        if (o===r || v.axis!==axis || Math.abs(o.position[axis]+v.line-p[axis]-line)>eps) return []
        // 上下階で同じ外壁を共有するスラブの帯は下階に担当させる。
        if (v.sign===sign && o.position[1]>=y) return []
        return [{offset:o.position[along]+(v.start+v.end)/2-p[along]-mid,width:v.end-v.start,
          bottom:o.position[1]-o.slab-y-base,height:o.node.height+2*o.slab}]
      }))
      const color = {north:'#b7b8b2',south:'#eee5d1',east:'#e2d6bf',west:'#cbc4b7'}[side]
      for (const s of splitWallSegments(end-start,top-y-base,[...cuts,...hidden])) {
        function band(low:number,high:number,tint:string) {
          const a = Math.max(s.bottom+base,low), c = Math.min(s.top+base,high)
          if (c-a>eps) b.face(at(s.start+mid,a),at(s.end+mid,c),normal,tint,'unlit')
        }
        const trim = Math.min(0.18,node.height/4)
        band(base,trim,'#998f80')
        band(trim,node.height,color)
        band(node.height,top-y,'#656f70')
      }
      for (const h of e.cuts) if (h.kind==='window') {
        // 透明面は窓ごとに1枚。細い縁は表裏とも既存の外壁メッシュへ結合する。
        const a = h.bottom ?? 0, c = a+h.height
        const l = h.offset-h.width/2, u = l+h.width
        const t = Math.min(0.045,h.width/8,h.height/8)
        for (const [x0,y0,x1,y1] of [[l,a,l+t,c],[u-t,a,u,c],[l+t,a,u-t,a+t],[l+t,c-t,u-t,c]]) {
          b.face(at(x0,y0),at(x1,y1),normal,'#405558','unlit')
          const back = h.transparent===false ? inside : b
          back.face(at(x0,y0),at(x1,y1),-normal as Normal,'#405558','unlit')
        }
        const min=at(l+t,a+t), max=at(u-t,c-t)
        if (h.transparent===false) {
          // 屋外がカリングされても室内側には明るい乳白色の面を残す。
          b.face(min,max,normal,'#638590','unlit')
          inside.face(min,max,-normal as Normal,'#e5f4ff','unlit')
        } else b.face(min,max,normal,'#aaceda','glass')
      }
    }
  }
  const project = (builder:Builder)=>shiftSpace(turnSpace(builder.space,rotation),origin).faces
  return {faces:project(b), insidePanes:project(inside)}
}

export function buildExterior(id:string,scene:WorldTree,rooms:Room[],shells:ReturnType<typeof shell>[],windows:Portal[]): Exterior {
  const b = new Builder()
  ground(b,scene,rooms)
  for (const s of shells) b.space.faces.push(...s.faces)
  return {id,space:b.space,windows,insidePanes:shells.flatMap(s=>s.insidePanes)}
}
