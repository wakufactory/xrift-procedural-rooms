import type { Detail, Vec } from '../../compile/space.ts'
import { brass, iron, ivory, oak, trim, walnut, type Interior } from './interior.ts'

const solid = { collision: true, shadow: true }

// 家具のローカルXYZ。ランダム版の左右反転は形状の生成時にのみ適用する。
export function furnish(room: Interior, fabric: string, mirror = 1) {
  const { b, point, facing } = room
  const flip = ([x,y,z]: Vec): Vec => [x*mirror,y,z]
  const at = (position: Vec) => point(flip(position))
  const box: Interior['box'] = (position, ...args) => room.box(flip(position), ...args)
  function sphere(position: Vec, radius: number | Vec, color: string, options?: Detail) {
    b.sphere(at(position),radius,color,options)
  }
  function cylinder(base: Vec, radius: number, height: number, color: string,
    options?: Detail & { top?: number }) {
    b.cylinder(at(base),radius,height,color,options)
  }
  function disc(center: Vec, radius: number, color: string, front = false) {
    b.disc(at(center),radius,front ? facing === 1 ? 3 : -3 : 2,color)
  }
  function triangle(a: Vec, c: Vec, d: Vec, color: string) {
    b.triangle(at(a),at(mirror > 0 ? c : d),at(mirror > 0 ? d : c),color)
  }

  function vase([x,y,z]: Vec) {
    cylinder([x,y,z], 0.092, 0.05, brass)
    sphere([x,y+0.16,z], [0.15,0.155,0.15], fabric, { shadow: true })
    cylinder([x,y+0.27,z], 0.07, 0.15, fabric, { top: 0.06 })
    cylinder([x,y+0.41,z], 0.072, 0.027, brass)
    disc([x,y+0.439,z], 0.054, iron)
    for (const s of [-1,0,1]) {
      const tip = y+0.83-0.12*Math.abs(s)
      cylinder([x+s*0.035,y+0.44,z], 0.008, tip-y-0.44, '#475f38')
      sphere([x+s*0.066,tip,z], 0.067, s ? '#ec9671' : ivory)
      const leaf = s || 1
      const a: Vec = [x+s*0.035,y+0.51,z], c: Vec = [x+leaf*0.22,y+0.67,z+0.04]
      const d: Vec = [x+leaf*0.085,y+0.63,z]
      triangle(a,c,d,'#6c893f')
      triangle(a,d,c,'#446235')
    }
  }

  function cup([x,y,z]: Vec, color: string) {
    cylinder([x,y,z], 0.11, 0.012, ivory)
    cylinder([x,y+0.012,z], 0.052, 0.115, color, {top:0.076})
    disc([x,y+0.129,z], 0.066, '#492b1b')
  }

  function rug(position: Vec, w: number, d: number, color: string) {
    const [x, base, z] = at(position)
    for (const [inset, paint] of [[0, color], [0.085, '#dbbf94'], [0.12, color]] as const) {
      const y = base + 0.005 + inset * 0.03
      b.face([x-w/2+inset, y, z-d/2+inset], [x+w/2-inset, y, z+d/2-inset], 2, paint)
    }
  }

  function table([x,y,z]: Vec, [w,h,d]: Vec, color = oak) {
    box([x,y+h-0.09,z], [w,0.09,d], color)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = x + sx*(w/2-0.1), pz = z - sz*(d/2-0.1)
      cylinder([px,y,pz], 0.035, h-0.09, walnut, { ...solid, top:0.055 })
      cylinder([px,y,pz], 0.039, 0.05, brass)
    }
  }

  function chair([x,y,z]: Vec, direction = 1) {
    cylinder([x,y,z], 0.27, 0.05, iron, solid)
    cylinder([x,y+0.05,z], 0.077, 0.33, walnut, { top:0.053, shadow:true })
    box([x,y+0.38,z], [0.57,0.1,0.52], fabric)
    for (const s of [-1,1]) cylinder([x+s*0.21,y+0.48,z-direction*0.217], 0.029, 0.35, walnut)
    box([x,y+0.79,z-direction*0.217], [0.57,0.18,0.065], oak)
    for (const s of [-1,1]) sphere([x+s*0.21,y+0.88,z-direction*0.182], 0.021, brass)
  }

  function plant([x,y,z]: Vec, h: number) {
    cylinder([x,y,z], 0.19, 0.45, '#b56041', { ...solid, top:0.265 })
    cylinder([x,y+0.435,z], 0.29, 0.085, '#df9164')
    disc([x,y+0.523,z], 0.253, '#442e24')
    cylinder([x,y+0.52,z], 0.05, h-0.52, walnut, {top:0.026})
    sphere([x,y+h+0.03,z], [0.32,0.39,0.32], '#49764d', {shadow:true})
    for (const s of [-1,1]) {
      sphere([x+s*0.26,y+h-0.17+s*0.09,z-s*0.085],[0.245,0.26,0.26],
        s > 0 ? '#829b53' : '#295841',{shadow:true})
    }
    for (let i = 0; i < 8; i++) {
      const angle = i*Math.PI/4, a = Math.cos(angle), c = Math.sin(angle)
      const base: Vec = [x,y+0.529,z], tip: Vec = [x+0.29*a,y+0.73+0.08*(i%2),z-0.29*c]
      const mid: Vec = [x+0.12*a-0.067*c,y+0.68,z-0.12*c-0.067*a]
      triangle(base,tip,mid,'#729143')
      triangle(base,mid,tip,'#385c3c')
    }
  }

  function print([x,y,z]: Vec) {
    box([x,y,z], [1.67,1.67,0.08], iron)
    const [cx, bottom, cz] = at([x,y,z+0.044])
    b.face([cx-0.79, bottom+0.045, cz], [cx+0.79, bottom+1.625, cz], facing === 1 ? 3 : -3, '#ffffff', 'print')
  }
  return { box, rug, table, chair, plant, print, fabric, sphere, cylinder, disc, triangle, vase, cup }
}

export const furniture = {
  lounge({ box, rug, fabric, table, plant, sphere, cup }) {
    rug([0,0,-0.59], 4.1, 2.95, '#af866d')
    box([0,0,-1.49], [2.92,0.32,0.95], walnut)
    box([0,0.32,-1.86], [2.92,0.72,0.21], fabric)
    for (const i of [-1, 0, 1]) box([i*0.84,0.32,-1.38], [0.82,0.2,0.73], fabric)
    for (const s of [-1, 1]) {
      box([s*1.36,0.32,-1.38], [0.2,0.4,0.74], fabric)
      sphere([s*0.96,0.79,-1.56], [0.275,0.275,0.145], s > 0 ? ivory : brass)
      sphere([s*0.96,0.79,-1.418], 0.033, fabric)
    }
    table([0,0,0], [1.65,0.38,0.73])
    box([-0.4,0.38,-0.04], [0.38,0.06,0.27], fabric, trim)
    cup([0.37,0.38,0.04], ivory)
    plant([2.25,0,-1.24], 1.68)
  },
  library({ box, chair, table, fabric, cup, disc }) {
    // 中央の支柱は天板下まで。棚板の奥端を背板の手前に合わせる。
    for (const x of [-1.84, 0, 1.84]) box([x,0,-2.38], [0.09,x === 0 ? 2.24 : 2.31,0.52], walnut)
    for (let i = 0; i <= 4; i++) {
      const y = 0.04 + i*0.55
      box([0,y,-2.38], [3.59,0.07,0.47], oak)
      if (i === 4) break
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
        const color = [fabric, '#b74833', '#2c5058', ivory, brass][(k+i+s+5)%5]
        box([s*(0.22+k*0.264),y+0.07,-2.33], [0.245,0.28+((k+2*i)%4)*0.05,0.35], color, trim)
      }
    }
    for (const s of [-1, 1]) {
      box([s*0.92,0.11,-2.6325], [1.75,2.13,0.035], walnut)
    }
    for (const s of [-1,1]) for (let i = 0; i < 4; i++) {
      disc([s*0.22,0.29+i*0.55,-2.15], 0.045, brass, true)
      box([s*0.749,0.19+i*0.55,-2.149], [0.19,0.033,0.01], ivory, trim)
    }
    cup([0.61,0.57,0.08], fabric)
    box([0.315,0.57,-0.05], [0.26,0.052,0.39], iron, trim)
    chair([-0.72,0,-0.17])
    table([0.48,0,0], [0.8,0.57,0.7])
  },
  dining({ table, chair, cylinder, disc, sphere, vase }) {
    table([0,0,0], [2.62,0.78,1.08])
    for (const s of [-1, 1]) for (const x of [-0.77, 0.77]) chair([x,0,-s*0.94], s)
    vase([0,0.78,0])
    for (const s of [-1, 1]) for (const x of [-0.77, 0.77]) {
      const z = -s*0.29
      cylinder([x,0.78,z], 0.16, 0.026, ivory, {top:0.19})
      disc([x,0.808,z], 0.16, '#e1c299')
      disc([x,0.81,z], 0.145, ivory)
      sphere([x,0.866,z], [0.1,0.062,0.072], '#cf8138')
      cylinder([x+0.27,0.78,z+0.09*s], 0.046, 0.16, '#44616d', {top:0.058})
      disc([x+0.27,0.942,z+0.09*s], 0.05, '#203039')
    }
  },
  bedroom({ box, table, fabric, rug, cylinder, sphere }) {
    rug([0,0,0.42], 3.6, 3.2, '#aa927d')
    box([0,0,0], [2.34,0.33,2.52], walnut)
    box([0,0,-1.35], [2.6,1.19,0.18], oak)
    box([0,0.33,0], [2.26,0.21,2.49], ivory)
    box([0,0.54,0.31], [2.31,0.12,1.9], fabric)
    box([0,0.66,0.9], [2.32,0.034,0.4], brass, trim)
    for (const s of [-1, 1]) {
      sphere([s*0.56,0.605,-0.94], [0.527,0.151,0.288], '#fff9e6')
      cylinder([s*1.8,0.54,-0.83], 0.16, 0.045, brass)
      cylinder([s*1.8,0.585,-0.83], 0.033, 0.29, walnut)
      cylinder([s*1.8,0.875,-0.83], 0.235, 0.29, '#f8dfad', {top:0.122, shadow:true})
      sphere([s*1.8,1.173,-0.83], 0.037, brass)
      table([s*1.8,0,-0.83], [0.65,0.54,0.62], walnut)
    }
  },
  piano({ box, table, fabric, rug, cylinder, disc, vase }) {
    rug([0,0,-0.47], 3.5, 2.8, fabric)
    box([0,0,-1.44], [2.28,1.45,0.53], iron)
    box([0,1.45,-1.4], [2.36,0.06,0.65], walnut)
    box([0,0.74,-0.9675], [2.28,0.12,0.415], iron)
    box([0,0.86,-0.94], [2.06,0.055,0.34], ivory, trim)
    for (let k = 0; k < 28; k++) {
      if (![2, 6].includes(k%7)) box([(k-13)*0.073,0.915,-1.02], [0.043,0.036,0.19], iron, trim)
    }
    for (const s of [-1, 1]) {
      cylinder([s*1.07,0,-0.87], 0.052, 0.74, iron, {top:0.077, ...solid})
      cylinder([s*1.07,0,-0.87], 0.065, 0.09, brass)
      disc([s*0.92,1.16,-1.167], 0.039, brass, true)
      box([s*0.18,1,-1.15], [0.35,0.35,0.04], ivory, trim)
    }
    for (let i = -1; i <= 1; i++) box([i*0.12,0.052,-1.03], [0.065,0.045,0.29], brass, trim)
    for (const s of [-1,1]) {
      for (let i = 0; i < 5; i++) box([s*0.18,1.115+0.025*i,-1.127], [0.29,0.006,0.004], iron, trim)
      for (let i = 0; i < 4; i++) {
        const x = s*0.18-0.09+i*0.06, y = 1.115+0.025*((i+2*s+5)%4)
        disc([x,y,-1.122], 0.018, iron, true)
        box([x+0.016,y,-1.122], [0.005,0.061,0.004], iron, trim)
      }
    }
    vase([-0.77,1.51,-1.43])
    table([0,0,0], [1.05,0.54,0.45], walnut)
  },
  studio({ box, chair, table, plant, fabric, triangle, disc, sphere }) {
    table([0,0,0], [2.86,0.79,1.04])
    chair([0,0,0.96], -1)
    box([0,0.79,-0.24], [0.13,0.22,0.14], iron)
    box([0,1.01,-0.24], [1.36,0.77,0.08], iron)
    box([0,1.05,-0.19], [1.27,0.69,0.018], '#41636a', trim)
    box([0,0.79,0.26], [0.78,0.04,0.24], ivory, trim)
    disc([0.31,1.52,-0.177], 0.114, '#f6bc78', true)
    triangle([-0.62,1.07,-0.175],[0.25,1.07,-0.175],[-0.21,1.59,-0.175],'#819d92')
    triangle([-0.19,1.07,-0.17],[0.62,1.07,-0.17],[0.19,1.44,-0.17],'#254657')
    sphere([0.56,0.812,0.24], [0.081,0.05,0.112], ivory)
    for (let i = 0; i < 4; i++) box([-1,0.79+i*0.065,0.1], [0.39,0.065,0.52], i%2 ? fabric : ivory, trim)
    plant([2.2,0,-0.94], 1.62)
  },
  stereo({ box, fabric, rug, disc, cylinder, sphere }) {
    rug([0,0,0.93], 4.7, 2.9, fabric)
    box([0,0,0], [2.48,0.66,0.65], oak)
    for (let i = -1; i <= 1; i++) box([i*0.81,0.08,0.34], [0.79,0.52,0.03], walnut, trim)
    box([0,0.66,0.02], [1.2,0.22,0.58], iron)
    box([0,0.71,0.32], [0.82,0.11,0.03], brass, trim)
    cylinder([0,0.88,0.02], 0.28, 0.028, '#181b21')
    disc([0,0.91,0.02], 0.1, '#c24426')
    for (const s of [-1,1]) {
      sphere([s*0.49,0.77,0.335], 0.054, brass)
      box([s*1.93,0,0.16], [0.68,1.56,0.62], walnut)
      box([s*1.93,0.07,0.48], [0.57,1.42,0.03], iron, trim)
      for (const y of [0.36,0.89,1.3]) {
        const r = y > 1 ? 0.115 : 0.228
        disc([s*1.93,y,0.5], r, brass, true)
        disc([s*1.93,y,0.506], r*0.91, '#171b1f', true)
        disc([s*1.93,y,0.512], r*0.75, '#626265', true)
        sphere([s*1.93,y,0.517], [r*0.4,r*0.4,r*0.26], y > 1 ? brass : iron)
      }
    }
  },
  gallery({ box, print, fabric, cylinder, sphere, triangle }) {
    box([0,0,-2.26], [2.75,2.61,0.18], ivory)
    print([0,0.62,-2.12])
    for (const s of [-1, 1]) {
      box([s*1.39,0,0], [0.95,0.89,0.95], ivory)
      cylinder([s*1.39,0.89,0], 0.407, 0.11, brass, solid)
    }
    cylinder([-1.39,1,0], 0.334, 0.51, fabric, {top:0.16, ...solid})
    sphere([-1.39,1.82,0], 0.318, brass, solid)
    const apex: Vec = [1.39,2.14,0]
    for (let i = 0; i < 6; i++) {
      const edge = (k: number): Vec => [1.39+0.38*Math.sin(k*Math.PI/3),1,+0.38*Math.cos(k*Math.PI/3)]
      triangle(edge(i),edge(i+1),apex,i%2 ? fabric : '#a54c32')
    }
  },
  garden({ plant, table, box, fabric }) {
    for (let i = -2; i <= 2; i++) plant([1.1*i,0,-2.15+0.24*Math.abs(i)], 1.86-Math.abs(i)*0.4)
    table([0,0,0], [2.21,0.42,0.62])
    for (const s of [-1, 1]) box([s*0.52,0.42,0], [0.88,0.08,0.56], fabric)
  },
  tea({ box, table, rug, fabric, cylinder, sphere, cup }) {
    rug([0,0,-0.03], 4.5, 3.2, '#bcaf80')
    table([0,0,0], [1.65,0.33,1.03], walnut)
    cylinder([0,0.33,0], 0.413, 0.035, iron)
    sphere([0,0.496,-0.07], [0.154,0.136,0.154], '#477067', {shadow:true})
    cylinder([0,0.603,-0.07], 0.092, 0.033, brass)
    sphere([0,0.66,-0.07], 0.034, iron)
    for (const s of [-1, 1]) {
      cylinder([s*1.42,0,0], 0.392, 0.132, fabric, solid)
      cylinder([s*1.42,0.106,0], 0.395, 0.012, brass)
      cup([s*0.233,0.365,0.14], ivory)
    }
    for (let i = -3; i <= 3; i++) box([i*0.58,0,-2.01], [0.115,2.5,0.22], walnut)
    for (const y of [0.12, 1.24, 2.3]) box([0,y,-1.87], [3.62,0.09,0.06], oak)
  },
} satisfies Record<string, (kit: ReturnType<typeof furnish>) => void>
