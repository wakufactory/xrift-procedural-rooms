import type { Floor } from './rooms.ts'
import { axes, type Face, type Normal, type Vec } from './space.ts'

type Rectangle = { room: string, index: number, face: Face, plane: number }
export type FaceOverlap = {
  a: string, b: string, normal: Normal, min: Vec, max: Vec, separation: number
}

// 建物座標（m）。近接面も拾うが、接合部の丸め誤差や共有辺は除く。
const planeTolerance = 0.0001
const edgeTolerance = 0.00001

export function findFaceOverlaps(floor: Floor): FaceOverlap[] {
  const groups = new Map<Normal, Rectangle[]>()
  const overlaps: FaceOverlap[] = []
  for (const {id,space} of floor.exterior ? [...floor.rooms,floor.exterior] : floor.rooms) {
    for (const [index,face] of space.faces.entries()) {
      if (face.surface) continue
      const {normal,min,max} = face
      const {n,sign} = axes(normal)
      // geometry() と同じく、箱の厚みのうち実際に描画する側を使う。
      const plane = sign > 0 ? max[n] : min[n]
      let group = groups.get(normal)
      if (!group) groups.set(normal, group = [])
      group.push({room:id,index,face,plane})
    }
  }
  for (const [normal,group] of groups) {
    const {n,u,v} = axes(normal)
    group.sort((a,b) => a.plane-b.plane)
    for (let i=0; i<group.length; i++) {
      const a = group[i]
      for (let j=i+1; j<group.length; j++) {
        const b = group[j]
        const separation = b.plane-a.plane
        if (separation > planeTolerance) break
        const f = a.face, g = b.face
        // 同色の発光文字は複数の矩形を重ねる。受光面は同色でも別々にベイクされる。
        if (f.finish === 'unlit' && g.finish === 'unlit' && f.color === g.color) continue
        const u0 = Math.max(f.min[u],g.min[u]), u1 = Math.min(f.max[u],g.max[u])
        if (u1-u0 <= edgeTolerance) continue
        const v0 = Math.max(f.min[v],g.min[v]), v1 = Math.min(f.max[v],g.max[v])
        if (v1-v0 <= edgeTolerance) continue
        const min: Vec = [0,0,0], max: Vec = [0,0,0]
        min[n] = max[n] = a.plane
        min[u] = u0
        min[v] = v0
        max[u] = u1
        max[v] = v1
        overlaps.push({a:a.room+'#'+a.index, b:b.room+'#'+b.index, normal, min, max, separation})
      }
    }
  }
  return overlaps
}
