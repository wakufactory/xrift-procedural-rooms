import { surfaceSize } from '../compile/surfaces.ts'
import { axes, type Face } from '../compile/space.ts'

export const padding = 2
export const range = 4
export type Chart = ReturnType<typeof axes> & {
  face: Face, x: number, y: number, w: number, h: number
}

export type Atlas = { size: number, charts: Chart[] }

// 各列の使用済み高さを記録し、長い廊下の横の空き領域も利用する。
function pack(charts: Chart[], size: number) {
  const heights = new Uint16Array(size)
  for (const chart of charts) {
    const width = chart.w + 2 * padding, height = chart.h + 2 * padding
    let best = size, left = 0
    for (let x = 0; x + width <= size && best > 0; x++) {
      let y = 0
      for (let i = x; i < x + width; i++) {
        y = Math.max(y, heights[i])
        if (y >= best) { x = i; break }
      }
      if (y < best) { best = y; left = x }
    }
    if (best + height > size) return false
    chart.x = left + padding
    chart.y = best + padding
    heights.fill(best + height, left, left + width)
  }
  return true
}

function makeCharts(faces: Face[], density: number, scale: number) {
  return faces.filter(f => f.finish !== 'unlit' && f.finish !== 'glass').map(face => {
    if (face.surface) {
      const [w,h] = surfaceSize(face.surface,density)
      return { ...axes(2), face, x: 0, y: 0, w, h }
    }
    const basis = axes(face.normal)
    const rate = face.flexibleDensity ? density * scale : density
    const pixels = (axis: number) => Math.max(2, Math.ceil((face.max[axis] - face.min[axis]) * rate))
    return { ...basis, face, x: 0, y: 0, w: pixels(basis.u), h: pixels(basis.v) }
  }).sort((a, b) => b.h - a.h)
}

export function unwrap(faces: Face[], density = 30): Atlas {
  const charts = makeCharts(faces, density, 1)
  for (const size of [256, 384, 512, 640]) {
    if (pack(charts, size)) return { size, charts }
  }
  // 640角を超える場合に限り、指定面だけを段階的に縮小する。
  if (faces.some(f => !f.surface && f.flexibleDensity)) {
    for (const scale of [0.9, 0.8, 0.7, 0.6, 0.5]) {
      const smaller = makeCharts(faces, density, scale)
      if (pack(smaller, 640)) return { size: 640, charts: smaller }
    }
  }
  for (const size of [768, 1024]) {
    if (pack(charts, size)) return { size, charts }
  }
  throw new Error('Lightmap atlas overflow. Reduce texels/m or split the space.')
}

export function dilate(pixels: Uint8Array, c: Chart, size: number) {
  for (let y = -padding; y < c.h + padding; y++) {
    const srcY = c.y + Math.max(0, Math.min(c.h - 1, y))
    for (let x = -padding; x < c.w + padding; x++) {
      if (y >= 0 && y < c.h && x >= 0 && x < c.w) continue
      const src = 4 * (srcY * size + c.x + Math.max(0, Math.min(c.w - 1, x)))
      pixels.copyWithin(4 * ((c.y + y) * size + c.x + x), src, src + 4)
    }
  }
}

// 粗いパスだけを面ごとに平滑化する。別の壁の照明を混ぜない。
export function* smoothPreview(pixels: Uint8Array, c: Chart, step: number, size: number) {
  const radius = (step - 1) / 2
  const row = new Uint8Array(Math.max(c.w, c.h))
  for (const vertical of [false, true]) {
    const stride = vertical ? size * 4 : 4
    const length = vertical ? c.h : c.w
    const lines = vertical ? c.w : c.h
    for (let line = 0; line < lines; line++) {
      const start = 4 * (c.y * size + c.x + line * (vertical ? 1 : size))
      for (let channel = 0; channel < 3; channel++) {
        for (let i = 0; i < length; i++) row[i] = pixels[start + i * stride + channel]
        let sum = 0
        for (let i = -radius; i <= radius; i++) sum += row[Math.min(length - 1, Math.max(i, 0))]
        for (let i = 0; i < length; i++) {
          pixels[start + i * stride + channel] = Math.round(sum / step)
          sum += row[Math.min(length - 1, i + radius + 1)] - row[Math.max(i - radius, 0)]
        }
      }
      if (line % 12 === 11) yield false
    }
  }
}
