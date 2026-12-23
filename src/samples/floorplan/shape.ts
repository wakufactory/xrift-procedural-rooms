import type { Box, Vec } from '../../compile/space.ts'
import type { PlanRoom } from './tree.ts'

export const sides = ['north','south','east','west'] as const
export type Side = typeof sides[number]

export const eps = 1e-6
export type Rect = { x: number, z: number, X: number, Z: number }
export type Edge = {side: Side, axis: 0|2, sign: 1|-1, along: 0|2, line:number, start:number, end:number}
export function rect([x,z]: number[],[w,d]: number[]): Rect {
  return {x:x-w/2,z:z-d/2,X:x+w/2,Z:z+d/2}
}
export const footprint = (r: PlanRoom) => r.areas?.map(a=>rect(a.position,a.size)) ?? [rect([0,0],r.size)]
export const box = (r: Rect,y: number,top: number): Box => ({min:[r.x,y,r.z],max:[r.X,top,r.Z]})
export const flat = ({min,max}: Box): Rect => ({x:min[0],z:min[2],X:max[0],Z:max[2]})
export function bounds(rs: Rect[]): Rect {
  return {x:Math.min(...rs.map(r=>r.x)),z:Math.min(...rs.map(r=>r.z)),
    X:Math.max(...rs.map(r=>r.X)),Z:Math.max(...rs.map(r=>r.Z))}
}
export function overlaps(a: Rect,b: Rect) {
  return Math.min(a.X,b.X)-Math.max(a.x,b.x)>eps && Math.min(a.Z,b.Z)-Math.max(a.z,b.z)>eps
}
export function contains(r: Rect,x: number,z: number) {
  return x>=r.x-eps && x<=r.X+eps && z>=r.z-eps && z<=r.Z+eps
}
// AからBの投影を除去。床の内側、上階に隠れない屋根、家具の収まり判定で共用。
export function subtractRects(input: Rect[], cuts: Rect[]) {
  let parts = input
  for (const b of cuts) parts = parts.flatMap(a=>{
    if (!overlaps(a,b)) return [a]
    const x = Math.max(a.x,b.x), X = Math.min(a.X,b.X)
    return [{...a,X:x},{...a,x:X},{...a,x,X,Z:b.z},{...a,x,X,z:b.Z}]
      .filter(r=>r.X-r.x>eps && r.Z-r.z>eps)
  })
  return parts
}
export function point(e: Edge,u: number,y: number,inset = 0): Vec {
  const k = e.line-e.sign*inset
  return e.axis===0 ? [k,y,u] : [u,y,k]
}
export function edge(r: Rect,side: Side): Edge {
  const sign = side==='west'||side==='north' ? -1 : 1
  return side==='west'||side==='east'
    ? {side,sign,axis:0,along:2,line:sign>0?r.X:r.x,start:r.z,end:r.Z}
    : {side,sign,axis:2,along:0,line:sign>0?r.Z:r.z,start:r.x,end:r.X}
}

// 矩形が接する辺を取り除き、同一直線上の外周だけを連結する。中庭の内周も残る。
export function outline(rs: Rect[]) {
  const edges = rs.flatMap(r=>sides.map(side=>edge(r,side)))
  const result: Edge[] = []
  for (const e of edges) {
    let parts = [e]
    for (const o of edges) {
      if (o.axis!==e.axis || o.sign===e.sign || Math.abs(o.line-e.line)>eps) continue
      parts = parts.flatMap(p=>[
        {...p,end:Math.min(p.end,o.start)}, {...p,start:Math.max(p.start,o.end)},
      ].filter(p=>p.end-p.start>eps))
    }
    result.push(...parts)
  }
  const merged: Edge[] = []
  for (const e of result.sort((a,b)=>a.start-b.start)) {
    const prev = merged.find(o=>o.side===e.side && Math.abs(o.line-e.line)<eps && Math.abs(o.end-e.start)<eps)
    if (prev) prev.end = e.end
    else merged.push(e)
  }
  return merged
}

function connected(rs: Rect[]) {
  const visited = new Set([rs[0]])
  for (const a of visited) for (const b of rs) {
    const dx = Math.min(a.X,b.X)-Math.max(a.x,b.x), dz = Math.min(a.Z,b.Z)-Math.max(a.z,b.z)
    if (Math.min(dx,dz)>=-eps && Math.max(dx,dz)>eps) visited.add(b)
  }
  return visited.size === rs.length
}

// 同じ幅で連続する床は1枚に戻す。矩形の共有辺に不要なUVの切れ目を残さない。
function mergeFloor(parts: Rect[]) {
  for (const [lo,hi,start,end] of [['x','X','z','Z'],['z','Z','x','X']] as const) {
    const merged: Rect[] = []
    for (const r of parts.sort((a,b)=>a[start]-b[start])) {
      const prev = merged.find(a=>Math.abs(a[lo]-r[lo])<eps && Math.abs(a[hi]-r[hi])<eps &&
        Math.abs(a[end]-r[start])<eps)
      if (prev) prev[end]=r[end]
      else merged.push({...r})
    }
    parts=merged
  }
  return parts
}

export function shape(node: PlanRoom,t: number) {
  const rs = footprint(node)
  for (const [i,r] of rs.entries()) {
    if (!(r.X-r.x>2*t && r.Z-r.z>2*t) || !Object.values(r).every(Number.isFinite) ||
        rs.slice(0,i).some(other=>overlaps(r,other))) throw Error('Invalid or overlapping areas: '+node.id)
  }
  if (!rs.length || !connected(rs)) throw Error('Disconnected areas: '+node.id)
  const walls = outline(rs).map(e=>{
    // 入隅では内壁を延長し、出隅では短くする。
    const inset = (u: number,dir: number) => {
      const [x,,z] = point(e,u+dir*eps*4,0,eps*4)
      return rs.some(r=>contains(r,x,z)) ? -t : t
    }
    const start = e.start+inset(e.start,-1), end = e.end-inset(e.end,1)
    if (end-start<=eps) throw Error('Wall too short: '+node.id)
    return {...e,innerStart:start,innerEnd:end}
  })
  const inside = subtractRects(rs,walls.map(e=>{
    const a = point(e,e.start-t,0,-t), b = point(e,e.end+t,0,t)
    return {x:Math.min(a[0],b[0]),z:Math.min(a[2],b[2]),X:Math.max(a[0],b[0]),Z:Math.max(a[2],b[2])}
  }))
  if (!inside.length || !connected(inside)) throw Error('Areas too narrow to join: '+node.id)
  return {rs,walls,inside:mergeFloor(inside),bounds:bounds(rs)}
}
