import { tessellate } from '../compile/surfaces.ts'
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { axes, type Face, type Vec } from '../compile/space.ts'
import type { Chart } from '../lighting/atlas.ts'

// 材質ごとに1メッシュ。矩形と小物の頂点を同じバッファに書き込む。
export function geometry(faces: Face[], charts: Map<Face, Chart>, size: number, stoneOrigin: Vec = [0,0,0]) {
  const positions: number[] = [], colors: number[] = [], uv: number[] = [], uv1: number[] = []
  const indices: number[] = []
  for (const face of faces) {
    const { min, max, finish } = face
    const chart = charts.get(face)
    const color = new Color(face.color)
    const base = positions.length / 3
    if (face.surface) {
      tessellate(face.surface, (p,a,b) => {
        positions.push(p.x,p.y,p.z)
        colors.push(color.r,color.g,color.b)
        uv.push(a,b)
        if (chart) uv1.push((chart.x+0.5+(chart.w-1)*a)/size, (chart.y+0.5+(chart.h-1)*b)/size)
      }, (a,b,c) => indices.push(base+a,base+b,base+c))
      continue
    }
    const { n, u, v, sign } = axes(face.normal)
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const p = [...min]
      p[n] = sign > 0 ? max[n] : min[n]
      p[u] = a ? max[u] : min[u]
      p[v] = b ? max[v] : min[v]
      positions.push(...p)
      colors.push(color.r, color.g, color.b)
      if (finish === 'stone') uv.push((p[u]+stoneOrigin[u]) / 2, (p[v]+stoneOrigin[v]) / 2)
      else uv.push(a, b)
      if (chart) uv1.push((chart.x + chart.w * a) / size, (chart.y + chart.h * b) / size)
    }
    for (const i of sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) indices.push(base + i)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new Float32BufferAttribute(colors, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  if (uv1.length) g.setAttribute('uv1', new Float32BufferAttribute(uv1, 2))
  g.setIndex(indices)
  return g
}
