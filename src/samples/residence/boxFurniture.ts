import { brass, iron, ivory, oak, trim, walnut, type Interior } from './interior.ts'

type Style = { fabric: string, mirror: number, dx: number, dz: number }

export function furnish(room: Interior, { fabric, mirror, dx, dz }: Style) {
  const { b, point, side } = room
  const box: Interior['box'] = (x, z, ...args) => room.box(dx + x * mirror, dz + z, ...args)

  function rug(w: number, d: number, color: string) {
    const [x, , z] = point(dx, 3.95 + dz, 0)
    for (const [inset, paint] of [[0, color], [0.085, '#dbbf94'], [0.12, color]] as const) {
      const y = 0.005 + inset * 0.03
      b.face([x-w/2+inset, y, z-d/2+inset], [x+w/2-inset, y, z+d/2-inset], 2, paint)
    }
  }

  function table(x: number, z: number, w: number, d: number, h: number, color = oak) {
    box(x, z, h-0.09, w, d, 0.09, color)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      box(x + sx*(w/2-0.1), z + sz*(d/2-0.1), 0, 0.08, 0.08, h-0.09, walnut)
    }
  }

  function chair(x: number, z: number, direction = 1) {
    box(x, z, 0, 0.43, 0.39, 0.38, walnut)
    box(x, z, 0.38, 0.57, 0.52, 0.1, fabric)
    box(x, z + direction * 0.235, 0.48, 0.57, 0.05, 0.49, oak)
  }

  function plant(x: number, z: number, h: number) {
    box(x, z, 0, 0.49, 0.49, 0.45, '#b56041')
    box(x, z, 0.45, 0.54, 0.54, 0.09, '#df9164')
    box(x, z, 0.54, 0.09, 0.09, h-0.54, walnut, trim)
    box(x, z, h-0.14, 0.39, 0.43, 0.5, '#456f45', { collision: false })
    for (const s of [-1, 1]) {
      box(x + s*0.29, z + s*0.1, h-0.36 + s*0.09, 0.36, 0.31, 0.37,
        s > 0 ? '#72934e' : '#315a44', { collision: false })
    }
  }

  function print(x: number, z: number, y: number) {
    box(x, z, y, 1.67, 0.08, 1.67, iron)
    const [cx, , cz] = point(dx + x * mirror, dz + z - 0.044, y)
    b.face([cx-0.79, y+0.045, cz], [cx+0.79, y+1.625, cz], side === 1 ? -3 : 3, '#ffffff', 'print')
  }
  return { box, rug, table, chair, plant, print, fabric }
}

export const furniture = {
  lounge({ box, rug, fabric, table, plant }) {
    rug(4.1, 2.95, '#af866d')
    box(0, 4.85, 0, 2.92, 0.95, 0.32, walnut)
    box(0, 5.22, 0.32, 2.92, 0.21, 0.72, fabric)
    for (const i of [-1, 0, 1]) box(i*0.84, 4.74, 0.32, 0.82, 0.73, 0.2, fabric)
    for (const s of [-1, 1]) {
      box(s*1.36, 4.74, 0.32, 0.2, 0.74, 0.4, fabric)
      box(s*0.96, 5, 0.52, 0.47, 0.21, 0.44, s > 0 ? ivory : brass, trim)
    }
    table(0, 3.36, 1.65, 0.73, 0.38)
    box(-0.4, 3.4, 0.38, 0.38, 0.27, 0.06, fabric, trim)
    plant(2.25, 4.6, 1.68)
  },
  library({ box, chair, table, fabric }) {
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
    chair(-0.72, 3.62)
    table(0.48, 3.45, 0.8, 0.7, 0.57)
  },
  dining({ table, chair, box, fabric }) {
    table(0, 3.96, 2.62, 1.08, 0.78)
    for (const s of [-1, 1]) for (const x of [-0.77, 0.77]) chair(x, 3.96+s*0.94, s)
    box(0, 3.96, 0.78, 0.24, 0.24, 0.29, fabric, trim)
    box(0, 3.96, 1.07, 0.13, 0.13, 0.13, brass, trim)
    for (const s of [-1, 1]) for (const x of [-0.77, 0.77]) {
      box(x, 3.96+s*0.29, 0.78, 0.42, 0.31, 0.025, ivory, trim)
    }
  },
  bedroom({ box, table, fabric, rug }) {
    rug(3.6, 3.2, '#aa927d')
    box(0, 4.37, 0, 2.34, 2.52, 0.33, walnut)
    box(0, 5.72, 0, 2.6, 0.18, 1.19, oak)
    box(0, 4.37, 0.33, 2.26, 2.49, 0.21, ivory)
    box(0, 4.06, 0.54, 2.31, 1.9, 0.12, fabric)
    box(0, 3.47, 0.66, 2.32, 0.4, 0.034, brass, trim)
    for (const s of [-1, 1]) {
      box(s*0.56, 5.31, 0.54, 0.94, 0.51, 0.16, '#fff9e6')
      table(s*1.8, 5.2, 0.65, 0.62, 0.54, walnut)
    }
  },
  piano({ box, table, fabric, rug }) {
    rug(3.5, 2.8, fabric)
    box(0, 4.92, 0, 2.28, 0.53, 1.45, iron)
    box(0, 4.88, 1.45, 2.36, 0.65, 0.06, walnut)
    box(0, 4.4475, 0.74, 2.28, 0.415, 0.12, iron)
    box(0, 4.42, 0.86, 2.06, 0.34, 0.055, ivory, trim)
    for (let k = 0; k < 28; k++) {
      if (![2, 6].includes(k%7)) box((k-13)*0.073, 4.5, 0.915, 0.043, 0.19, 0.036, iron, trim)
    }
    for (const s of [-1, 1]) {
      box(s*1.07, 4.35, 0, 0.12, 0.12, 0.74, iron)
      box(s*0.18, 4.63, 1, 0.35, 0.04, 0.35, ivory, trim)
    }
    table(0, 3.48, 1.05, 0.45, 0.54, walnut)
  },
  studio({ box, chair, table, plant, fabric }) {
    table(0, 4.36, 2.86, 1.04, 0.79)
    chair(0, 3.4, -1)
    box(0, 4.6, 0.79, 0.13, 0.14, 0.22, iron)
    box(0, 4.6, 1.01, 1.36, 0.08, 0.77, iron)
    box(0, 4.55, 1.05, 1.27, 0.018, 0.69, '#41636a', trim)
    box(0, 4.1, 0.79, 0.78, 0.24, 0.04, ivory, trim)
    for (let i = 0; i < 4; i++) box(-1, 4.26, 0.79+i*0.065, 0.39, 0.52, 0.065, i%2 ? fabric : ivory, trim)
    plant(2.2, 5.3, 1.62)
  },
  stereo({ box, fabric, rug }) {
    rug(4.7, 2.9, fabric)
    box(0, 4.88, 0, 2.48, 0.65, 0.66, oak)
    for (let i = -1; i <= 1; i++) box(i*0.81, 4.54, 0.08, 0.79, 0.03, 0.52, walnut, trim)
    box(0, 4.86, 0.66, 1.2, 0.58, 0.22, iron)
    box(0, 4.56, 0.71, 0.82, 0.03, 0.11, brass, trim)
    for (const s of [-1, 1]) {
      box(s*1.93, 4.72, 0, 0.68, 0.62, 1.56, walnut)
      box(s*1.93, 4.4, 0.07, 0.57, 0.03, 1.42, iron, trim)
      for (const y of [0.2, 0.73, 1.19]) {
        const w = y > 1 ? 0.19 : 0.39
        box(s*1.93, 4.37, y, w, 0.04, w, y > 1 ? brass : '#555154', trim)
      }
    }
  },
  gallery({ box, print, fabric }) {
    box(0, 5.93, 0, 2.75, 0.18, 2.61, ivory)
    print(0, 5.79, 0.62)
    for (const s of [-1, 1]) {
      box(s*1.39, 3.67, 0, 0.95, 0.95, 0.89, ivory)
      box(s*1.39, 3.67, 0.89, 0.62, 0.62, s > 0 ? 0.45 : 0.8, fabric)
      box(s*1.48, 3.67, s > 0 ? 1.34 : 1.69, 0.37, 0.38, 0.38, brass)
    }
  },
  garden({ plant, table, box, fabric }) {
    for (let i = -2; i <= 2; i++) plant(1.1*i, 5.35-0.24*Math.abs(i), 1.86-Math.abs(i)*0.4)
    table(0, 3.2, 2.21, 0.62, 0.42)
    for (const s of [-1, 1]) box(s*0.52, 3.2, 0.42, 0.88, 0.56, 0.08, fabric)
  },
  tea({ box, table, rug, fabric }) {
    rug(4.5, 3.2, '#bcaf80')
    table(0, 3.92, 1.65, 1.03, 0.33, walnut)
    box(0, 3.92, 0.33, 0.56, 0.43, 0.05, iron, trim)
    for (const s of [-1, 1]) {
      box(s*1.42, 3.92, 0, 0.67, 0.69, 0.13, fabric)
      box(s*0.14, 3.92, 0.38, 0.11, 0.11, 0.13, ivory, trim)
    }
    for (let i = -3; i <= 3; i++) box(i*0.58, 5.93, 0, 0.115, 0.22, 2.5, walnut)
    for (const y of [0.12, 1.24, 2.3]) box(0, 5.79, y, 3.62, 0.06, 0.09, oak)
  },
} satisfies Record<string, (kit: ReturnType<typeof furnish>) => void>
