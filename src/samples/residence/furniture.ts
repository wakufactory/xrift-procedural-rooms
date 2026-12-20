import type { Detail, Vec } from '../../compile/space.ts'
import { brass, iron, ivory, oak, trim, walnut, type Interior } from './interior.ts'

const solid = { collision: true, shadow: true }

type Style = { fabric: string, mirror: number, dx: number, dz: number }

export function furnish(room: Interior, { fabric, mirror, dx, dz }: Style) {
  const { b, point, side } = room
  const box: Interior['box'] = (x, z, ...args) => room.box(dx + x * mirror, dz + z, ...args)

  const at = (x: number, z: number, y: number) => point(dx+x*mirror, dz+z, y)
  function sphere(x: number, z: number, y: number, radius: number | Vec, color: string, options?: Detail) {
    b.sphere(at(x,z,y), radius, color, options)
  }
  function cylinder(x: number, z: number, y: number, radius: number, h: number, color: string,
    options?: Detail & { top?: number }) {
    b.cylinder(at(x,z,y), radius, h, color, options)
  }
  function disc(x: number, z: number, y: number, radius: number, color: string, front = false) {
    b.disc(at(x,z,y), radius, front ? side === 1 ? -3 : 3 : 2, color)
  }
  // 三角形は家具の鏡像反転時にも表裏を維持する。
  function triangle(a: Vec, c: Vec, d: Vec, color: string) {
    b.triangle(at(...a), at(...(mirror > 0 ? c : d)), at(...(mirror > 0 ? d : c)), color)
  }

  function vase(x: number, z: number, y: number) {
    cylinder(x,z,y,0.092,0.05,brass)
    sphere(x,z,y+0.16,[0.15,0.155,0.15],fabric,{ shadow: true })
    cylinder(x,z,y+0.27,0.07,0.15,fabric,{ top: 0.06 })
    cylinder(x,z,y+0.41,0.072,0.027,brass)
    disc(x,z,y+0.439,0.054,iron)
    for (const s of [-1,0,1]) {
      const tip = y+0.83-0.12*Math.abs(s)
      cylinder(x+s*0.035,z,y+0.44,0.008,tip-y-0.44,'#475f38')
      sphere(x+s*0.066,z,tip,0.067,s ? '#ec9671' : ivory)
      const leaf = s || 1
      const a: Vec = [x+s*0.035,z,y+0.51], c: Vec = [x+leaf*0.22,z-0.04,y+0.67]
      const d: Vec = [x+leaf*0.085,z,y+0.63]
      triangle(a,c,d,'#6c893f')
      triangle(a,d,c,'#446235')
    }
  }

  function cup(x: number, z: number, y: number, color: string) {
    cylinder(x,z,y,0.11,0.012,ivory)
    cylinder(x,z,y+0.012,0.052,0.115,color,{top:0.076})
    disc(x,z,y+0.129,0.066,'#492b1b')
  }

  function rug(w: number, d: number, color: string) {
    const [x, base, z] = point(dx, 3.95 + dz, 0)
    for (const [inset, paint] of [[0, color], [0.085, '#dbbf94'], [0.12, color]] as const) {
      const y = base + 0.005 + inset * 0.03
      b.face([x-w/2+inset, y, z-d/2+inset], [x+w/2-inset, y, z+d/2-inset], 2, paint)
    }
  }

  function table(x: number, z: number, w: number, d: number, h: number, color = oak) {
    box(x, z, h-0.09, w, d, 0.09, color)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = x + sx*(w/2-0.1), pz = z + sz*(d/2-0.1)
      cylinder(px,pz,0,0.035,h-0.09,walnut,{ ...solid, top:0.055 })
      cylinder(px,pz,0,0.039,0.05,brass)
    }
  }

  function chair(x: number, z: number, direction = 1) {
    cylinder(x,z,0,0.27,0.05,iron,solid)
    cylinder(x,z,0.05,0.077,0.33,walnut,{ top:0.053, shadow:true })
    box(x, z, 0.38, 0.57, 0.52, 0.1, fabric)
    for (const s of [-1,1]) cylinder(x+s*0.21,z+direction*0.217,0.48,0.029,0.35,walnut)
    box(x, z+direction*0.217, 0.79, 0.57, 0.065, 0.18, oak)
    for (const s of [-1,1]) sphere(x+s*0.21,z+direction*0.182,0.88,0.021,brass)
  }

  function plant(x: number, z: number, h: number) {
    cylinder(x,z,0,0.19,0.45,'#b56041',{ ...solid, top:0.265 })
    cylinder(x,z,0.435,0.29,0.085,'#df9164')
    disc(x,z,0.523,0.253,'#442e24')
    cylinder(x,z,0.52,0.05,h-0.52,walnut,{top:0.026})
    sphere(x,z,h+0.03,[0.32,0.39,0.32],'#49764d',{shadow:true})
    for (const s of [-1,1]) {
      sphere(x+s*0.26,z+s*0.085,h-0.17+s*0.09,[0.245,0.26,0.26],
        s > 0 ? '#829b53' : '#295841',{shadow:true})
    }
    for (let i = 0; i < 8; i++) {
      const angle = i*Math.PI/4, a = Math.cos(angle), c = Math.sin(angle)
      const base: Vec = [x,z,0.529], tip: Vec = [x+0.29*a,z+0.29*c,0.73+0.08*(i%2)]
      const mid: Vec = [x+0.12*a-0.067*c,z+0.12*c+0.067*a,0.68]
      triangle(base,tip,mid,'#729143')
      triangle(base,mid,tip,'#385c3c')
    }
  }

  function print(x: number, z: number, y: number) {
    box(x, z, y, 1.67, 0.08, 1.67, iron)
    const [cx, bottom, cz] = point(dx + x * mirror, dz + z - 0.044, y)
    b.face([cx-0.79, bottom+0.045, cz], [cx+0.79, bottom+1.625, cz], side === 1 ? -3 : 3, '#ffffff', 'print')
  }
  return { box, rug, table, chair, plant, print, fabric, sphere, cylinder, disc, triangle, vase, cup }
}

export const furniture = {
  lounge({ box, rug, fabric, table, plant, sphere, cup }) {
    rug(4.1, 2.95, '#af866d')
    box(0, 4.85, 0, 2.92, 0.95, 0.32, walnut)
    box(0, 5.22, 0.32, 2.92, 0.21, 0.72, fabric)
    for (const i of [-1, 0, 1]) box(i*0.84, 4.74, 0.32, 0.82, 0.73, 0.2, fabric)
    for (const s of [-1, 1]) {
      box(s*1.36, 4.74, 0.32, 0.2, 0.74, 0.4, fabric)
      sphere(s*0.96,4.92,0.79,[0.275,0.275,0.145],s > 0 ? ivory : brass)
      sphere(s*0.96,4.778,0.79,0.033,fabric)
    }
    table(0, 3.36, 1.65, 0.73, 0.38)
    box(-0.4, 3.4, 0.38, 0.38, 0.27, 0.06, fabric, trim)
    cup(0.37,3.32,0.38,ivory)
    plant(2.25, 4.6, 1.68)
  },
  library({ box, chair, table, fabric, cup, disc }) {
    // 中央の支柱は天板下まで。棚板の奥端を背板の手前に合わせる。
    for (const x of [-1.84, 0, 1.84]) box(x, 5.83, 0, 0.09, 0.52, x === 0 ? 2.24 : 2.31, walnut)
    for (let i = 0; i <= 4; i++) {
      const y = 0.04 + i*0.55
      box(0, 5.83, y, 3.59, 0.47, 0.07, oak)
      if (i === 4) break
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
        const color = [fabric, '#b74833', '#2c5058', ivory, brass][(k+i+s+5)%5]
        box(s*(0.22+k*0.264), 5.78, y+0.07, 0.245, 0.35, 0.28+((k+2*i)%4)*0.05, color, trim)
      }
    }
    for (const s of [-1, 1]) {
      box(s*0.92, 6.0825, 0.11, 1.75, 0.035, 2.13, walnut)
    }
    for (const s of [-1,1]) for (let i = 0; i < 4; i++) {
      disc(s*0.22,5.6,0.29+i*0.55,0.045,brass,true)
      box(s*0.749,5.599,0.19+i*0.55,0.19,0.01,0.033,ivory,trim)
    }
    cup(0.61,3.37,0.57,fabric)
    box(0.315,3.5,0.57,0.26,0.39,0.052,iron,trim)
    chair(-0.72, 3.62)
    table(0.48, 3.45, 0.8, 0.7, 0.57)
  },
  dining({ table, chair, cylinder, disc, sphere, vase }) {
    table(0, 3.96, 2.62, 1.08, 0.78)
    for (const s of [-1, 1]) for (const x of [-0.77, 0.77]) chair(x, 3.96+s*0.94, s)
    vase(0,3.96,0.78)
    for (const s of [-1, 1]) for (const x of [-0.77, 0.77]) {
      const z = 3.96+s*0.29
      cylinder(x,z,0.78,0.16,0.026,ivory,{top:0.19})
      disc(x,z,0.808,0.16,'#e1c299')
      disc(x,z,0.81,0.145,ivory)
      sphere(x,z,0.866,[0.1,0.062,0.072],'#cf8138')
      cylinder(x+0.27,z-0.09*s,0.78,0.046,0.16,'#44616d',{top:0.058})
      disc(x+0.27,z-0.09*s,0.942,0.05,'#203039')
    }
  },
  bedroom({ box, table, fabric, rug, cylinder, sphere }) {
    rug(3.6, 3.2, '#aa927d')
    box(0, 4.37, 0, 2.34, 2.52, 0.33, walnut)
    box(0, 5.72, 0, 2.6, 0.18, 1.19, oak)
    box(0, 4.37, 0.33, 2.26, 2.49, 0.21, ivory)
    box(0, 4.06, 0.54, 2.31, 1.9, 0.12, fabric)
    box(0, 3.47, 0.66, 2.32, 0.4, 0.034, brass, trim)
    for (const s of [-1, 1]) {
      sphere(s*0.56,5.31,0.605,[0.527,0.151,0.288],'#fff9e6')
      cylinder(s*1.8,5.2,0.54,0.16,0.045,brass)
      cylinder(s*1.8,5.2,0.585,0.033,0.29,walnut)
      cylinder(s*1.8,5.2,0.875,0.235,0.29,'#f8dfad',{top:0.122, shadow:true})
      sphere(s*1.8,5.2,1.173,0.037,brass)
      table(s*1.8, 5.2, 0.65, 0.62, 0.54, walnut)
    }
  },
  piano({ box, table, fabric, rug, cylinder, disc, vase }) {
    rug(3.5, 2.8, fabric)
    box(0, 4.92, 0, 2.28, 0.53, 1.45, iron)
    box(0, 4.88, 1.45, 2.36, 0.65, 0.06, walnut)
    box(0, 4.4475, 0.74, 2.28, 0.415, 0.12, iron)
    box(0, 4.42, 0.86, 2.06, 0.34, 0.055, ivory, trim)
    for (let k = 0; k < 28; k++) {
      if (![2, 6].includes(k%7)) box((k-13)*0.073, 4.5, 0.915, 0.043, 0.19, 0.036, iron, trim)
    }
    for (const s of [-1, 1]) {
      cylinder(s*1.07,4.35,0,0.052,0.74,iron,{top:0.077,...solid})
      cylinder(s*1.07,4.35,0,0.065,0.09,brass)
      disc(s*0.92,4.647,1.16,0.039,brass,true)
      box(s*0.18, 4.63, 1, 0.35, 0.04, 0.35, ivory, trim)
    }
    for (let i = -1; i <= 1; i++) box(i*0.12,4.51,0.052,0.065,0.29,0.045,brass,trim)
    for (const s of [-1,1]) {
      for (let i = 0; i < 5; i++) box(s*0.18,4.607,1.115+0.025*i,0.29,0.004,0.006,iron,trim)
      for (let i = 0; i < 4; i++) {
        const x = s*0.18-0.09+i*0.06, y = 1.115+0.025*((i+2*s+5)%4)
        disc(x,4.602,y,0.018,iron,true)
        box(x+0.016,4.602,y,0.005,0.004,0.061,iron,trim)
      }
    }
    vase(-0.77,4.91,1.51)
    table(0, 3.48, 1.05, 0.45, 0.54, walnut)
  },
  studio({ box, chair, table, plant, fabric, triangle, disc, sphere }) {
    table(0, 4.36, 2.86, 1.04, 0.79)
    chair(0, 3.4, -1)
    box(0, 4.6, 0.79, 0.13, 0.14, 0.22, iron)
    box(0, 4.6, 1.01, 1.36, 0.08, 0.77, iron)
    box(0, 4.55, 1.05, 1.27, 0.018, 0.69, '#41636a', trim)
    box(0, 4.1, 0.79, 0.78, 0.24, 0.04, ivory, trim)
    disc(0.31,4.537,1.52,0.114,'#f6bc78',true)
    triangle([-0.62,4.535,1.07],[0.25,4.535,1.07],[-0.21,4.535,1.59],'#819d92')
    triangle([-0.19,4.53,1.07],[0.62,4.53,1.07],[0.19,4.53,1.44],'#254657')
    sphere(0.56,4.12,0.812,[0.081,0.05,0.112],ivory)
    for (let i = 0; i < 4; i++) box(-1, 4.26, 0.79+i*0.065, 0.39, 0.52, 0.065, i%2 ? fabric : ivory, trim)
    plant(2.2, 5.3, 1.62)
  },
  stereo({ box, fabric, rug, disc, cylinder, sphere }) {
    rug(4.7, 2.9, fabric)
    box(0, 4.88, 0, 2.48, 0.65, 0.66, oak)
    for (let i = -1; i <= 1; i++) box(i*0.81, 4.54, 0.08, 0.79, 0.03, 0.52, walnut, trim)
    box(0, 4.86, 0.66, 1.2, 0.58, 0.22, iron)
    box(0, 4.56, 0.71, 0.82, 0.03, 0.11, brass, trim)
    cylinder(0,4.86,0.88,0.28,0.028,'#181b21')
    disc(0,4.86,0.91,0.1,'#c24426')
    for (const s of [-1,1]) {
      sphere(s*0.49,4.545,0.77,0.054,brass)
      box(s*1.93, 4.72, 0, 0.68, 0.62, 1.56, walnut)
      box(s*1.93, 4.4, 0.07, 0.57, 0.03, 1.42, iron, trim)
      for (const y of [0.36,0.89,1.3]) {
        const r = y > 1 ? 0.115 : 0.228
        disc(s*1.93,4.38,y,r,brass,true)
        disc(s*1.93,4.374,y,r*0.91,'#171b1f',true)
        disc(s*1.93,4.368,y,r*0.75,'#626265',true)
        sphere(s*1.93,4.363,y,[r*0.4,r*0.4,r*0.26],y > 1 ? brass : iron)
      }
    }
  },
  gallery({ box, print, fabric, cylinder, sphere, triangle }) {
    box(0, 5.93, 0, 2.75, 0.18, 2.61, ivory)
    print(0, 5.79, 0.62)
    for (const s of [-1, 1]) {
      box(s*1.39, 3.67, 0, 0.95, 0.95, 0.89, ivory)
      cylinder(s*1.39,3.67,0.89,0.407,0.11,brass,solid)
    }
    cylinder(-1.39,3.67,1,0.334,0.51,fabric,{top:0.16,...solid})
    sphere(-1.39,3.67,1.82,0.318,brass,solid)
    const apex: Vec = [1.39,3.67,2.14]
    for (let i = 0; i < 6; i++) {
      const edge = (k: number): Vec => [1.39+0.38*Math.sin(k*Math.PI/3),3.67-0.38*Math.cos(k*Math.PI/3),1]
      triangle(edge(i),edge(i+1),apex,i%2 ? fabric : '#a54c32')
    }
  },
  garden({ plant, table, box, fabric }) {
    for (let i = -2; i <= 2; i++) plant(1.1*i, 5.35-0.24*Math.abs(i), 1.86-Math.abs(i)*0.4)
    table(0, 3.2, 2.21, 0.62, 0.42)
    for (const s of [-1, 1]) box(s*0.52, 3.2, 0.42, 0.88, 0.56, 0.08, fabric)
  },
  tea({ box, table, rug, fabric, cylinder, sphere, cup }) {
    rug(4.5, 3.2, '#bcaf80')
    table(0, 3.92, 1.65, 1.03, 0.33, walnut)
    cylinder(0,3.92,0.33,0.413,0.035,iron)
    sphere(0,3.99,0.496,[0.154,0.136,0.154],'#477067',{shadow:true})
    cylinder(0,3.99,0.603,0.092,0.033,brass)
    sphere(0,3.99,0.66,0.034,iron)
    for (const s of [-1, 1]) {
      cylinder(s*1.42,3.92,0,0.392,0.132,fabric,solid)
      cylinder(s*1.42,3.92,0.106,0.395,0.012,brass)
      cup(s*0.233,3.78,0.365,ivory)
    }
    for (let i = -3; i <= 3; i++) box(i*0.58, 5.93, 0, 0.115, 0.22, 2.5, walnut)
    for (const y of [0.12, 1.24, 2.3]) box(0, 5.79, y, 3.62, 0.06, 0.09, oak)
  },
} satisfies Record<string, (kit: ReturnType<typeof furnish>) => void>
