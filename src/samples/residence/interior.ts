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
export function interior(b: Builder, center: number, entry: number, side: 1 | -1, depth: number, height: number, baseY = 0) {
  function point(x: number, depth: number, y: number): Vec {
    return [center - side * x, baseY + y, entry + side * depth]
  }
  function box(x: number, depth: number, y: number, w: number, d: number, h: number,
    color: string, options: Parameters<Builder['block']>[3] = {}) {
    const [cx, cy, cz] = point(x, depth, y)
    b.block([cx-w/2, cy, cz-d/2], [cx+w/2, cy+h, cz+d/2], color, options)
  }
  return { b, center, side, point, box, depth, height }
}
export type Interior = ReturnType<typeof interior>

export function surfaces(b: Builder, left: number, right: number, z0: number, z1: number, height: number) {
  b.face([left, 0, z0], [right, 0, z1], 2, '#cec6b7', 'stone')
  b.face([left, height, z0], [right, height, z1], -2, ivory)
}

// 色板だけを廊下に結合する。文字は壁から廊下側へ出し、色板との間も空ける。
export function numberPlate(hall: Builder, x: number, side: number, number: number, color: string) {
  const cx = x-side*2.1, y = 1.58, z = (side > 0 ? 3.6 : 0)-side*0.008
  const halfWidth = 0.79*0.75/2
  hall.face([cx-halfWidth,y-0.18,z], [cx+halfWidth,y+0.18,z], side > 0 ? -3 : 3, color, 'unlit')
  hall.space.signs.push({
    text: String(number).padStart(2,'0'), position: [cx,y,z-side*0.005],
    yaw: side > 0 ? Math.PI : 0, fontSize: 0.32, color: ivory,
  })
}
