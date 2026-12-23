import type { Box, Normal, Space, Vec } from './space.ts'

// Y軸の正方向に90度単位。浮動小数のsin/cosを使わず、接合辺の座標を維持する。
export function turn([x,y,z]: Vec, degrees: number): Vec {
  switch ((degrees%360+360)%360) {
    case 0: return [x,y,z]
    case 90: return [z,y,-x]
    case 180: return [-x,y,-z]
    case 270: return [-z,y,x]
    default: throw Error('Building rotation must be a multiple of 90')
  }
}
export function turnBox<T extends Box>(b:T, degrees:number): T {
  const a = turn(b.min,degrees), c = turn(b.max,degrees)
  return {...b,min:[Math.min(a[0],c[0]),a[1],Math.min(a[2],c[2])],max:[Math.max(a[0],c[0]),c[1],Math.max(a[2],c[2])]}
}
export function turnNormal(normal: Normal,degrees:number): Normal {
  const v: Vec = [0,0,0]
  v[Math.abs(normal)-1] = Math.sign(normal)
  const [x,y,z] = turn(v,degrees)
  return (x||2*y||3*z) as Normal
}
export function turnSpace(s: Space,degrees:number): Space {
  if (!degrees) return s
  const rotate = (v: Vec) => turn(v,degrees)
  return {
    faces:s.faces.map(f=>{
      const a = turnBox(f,degrees), u = a.surface
      if (!u) a.normal = turnNormal(a.normal,degrees)
      else if (u.kind==='sphere') a.surface = {...u,center:rotate(u.center),radii:rotate(u.radii).map(Math.abs) as Vec}
      else if (u.kind==='cylinder') a.surface = {...u,base:rotate(u.base)}
      else a.surface = {...u,origin:rotate(u.origin),a:rotate(u.a),b:rotate(u.b)}
      return a
    }),
    lights:s.lights.map(l=>({...l,position:rotate(l.position),span:l.span && rotate(l.span),target:l.target && rotate(l.target)})),
    sun:s.sun && {...s.sun,direction:rotate(s.sun.direction)},
    blockers:s.blockers.map(b=>turnBox(b,degrees)),colliders:s.colliders.map(b=>turnBox(b,degrees)),
    signs:s.signs.map(o=>({...o,position:rotate(o.position),yaw:o.yaw+degrees*Math.PI/180})),
  }
}
