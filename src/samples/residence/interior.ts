import type { Builder, Vec } from '../../compile/space.ts'

export const hallHeight = 3.6
export const ivory = '#f3eee3'
export const oak = '#ba8153'
export const walnut = '#764732'
export const iron = '#302e30'
export const brass = '#d3a365'
export const glow = { finish: 'unlit', shadow: false, collision: false } as const
export const trim = { collision: false, shadow: false } as const

// 入口中央を原点に、室内を向いた右方向・奥行き・床からの高さで指定する。
export function interior(b: Builder, center: number, entry: number, side: 1 | -1, depth: number, height: number) {
  function point(x: number, depth: number, y: number): Vec {
    return [center - side * x, y, entry + side * depth]
  }
  function box(x: number, depth: number, y: number, w: number, d: number, h: number,
    color: string, options: Parameters<Builder['block']>[3] = {}) {
    const [cx, , cz] = point(x, depth, y)
    b.block([cx-w/2, y, cz-d/2], [cx+w/2, y+h, cz+d/2], color, options)
  }
  return { b, center, side, point, box, depth, height }
}
export type Interior = ReturnType<typeof interior>
