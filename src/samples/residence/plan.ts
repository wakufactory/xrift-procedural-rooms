import { presets, type RoomObject } from './tree.ts'
import { furniture } from './furniture.ts'
import { lighting } from './lighting.ts'

export const wings = 4
const fabrics = ['#387570', '#bf593d', '#345673', '#d09a42', '#727944', '#8a5055']
const walls = ['#d6dfd8', '#ebd2b6', '#b8cccd', '#e7dfcd', '#e0b5a1', '#c0c7b0']

export const sizes = {
  compact: { depth: 4.5, height: 2.6 },
  standard: { depth: 6.8, height: 3.6 },
  long: { depth: 10, height: 3.2 },
  tall: { depth: 8, height: 5.5 },
  atrium: { depth: 12, height: 8 },
} as const
export type Size = keyof typeof sizes

export const compactItems = ['lounge','dining','bedroom','studio','stereo']
export type RoomPatch = {
  item?: keyof typeof furniture
  lamp?: keyof typeof lighting
  type?: Size
  wall?: string
  fabric?: string
  children?: RoomObject[]
}

export function plan(seed: number, varied = true, edits: Record<number, RoomPatch> = {}) {
  let state = seed >>> 0
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296)
  function shuffle<T>(values: T[]) {
    for (let i = values.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[values[i], values[j]] = [values[j], values[i]]
    }
    return values
  }
  const items = shuffle(Object.keys(furniture) as (keyof typeof furniture)[])
  const lamps = shuffle(Object.keys(lighting) as (keyof typeof lighting)[])
  // 周ごとに対応をずらす。10組ずつ両方を使い切ってから、次の周に進む。
  const pairs = []
  for (let shift = 0; pairs.length < wings * 6; shift++) {
    const round = items.map((item, i) => ({ item, lamp: lamps[(i + shift) % lamps.length] }))
    pairs.push(...shuffle(round))
  }
  const designs = pairs.slice(0, wings * 6).map(pair => {
    const tone = Math.floor(random() * fabrics.length)
    return { ...pair, fabric: fabrics[tone], wall: walls[tone],
      mirror: random() < 0.5 ? -1 : 1, dx: random() * 0.56 - 0.28, dz: random() * 0.4 - 0.2 }
  })

  // 寸法は調度と照明の抽選後に決め、固定寸法版と同じシードで比較できるようにする。
  const types: Size[] = designs.map(() => 'standard')
  if (varied) {
    const order = shuffle(designs.map((_,i) => i))
    // 実寸の家具を維持し、奥行き4.5mに収まるセットから選ぶ。
    const compact = order.filter(i =>
      compactItems.includes(designs[i].item)).slice(0, wings)
    for (const i of compact) types[i] = 'compact'
    const rest = order.filter(i => types[i] !== 'compact')
    // 長い部屋6室、高天井4室、吹き抜け2室。残りは標準室。
    for (const [k,i] of rest.entries()) {
      if (k < 2) types[i] = 'atrium'
      else if (k < 6) types[i] = 'tall'
      else if (k < 12) types[i] = 'long'
    }
  }
  return designs.map((original,i) => {
    const patch = edits[i+1]
    const type = patch?.type ?? types[i]
    // 常に同じ順番でキーを作り、内容の変わらない setRoom で再ベイクしない。
    const design = { ...original, wall:patch?.wall ?? original.wall, fabric:patch?.fabric ?? original.fabric,
      item:patch?.item ?? original.item, lamp:patch?.lamp ?? original.lamp }
    const children = patch?.children ?? presets(design)
    const furnishing = children.find(o => o.kind === 'furniture')
    const lights = children.find(o => o.kind === 'lighting')
    // 既存の操作パネル用の表示値。生成は children を使う。
    if (furnishing) {
      design.item = furnishing.item
      design.fabric = furnishing.fabric
    }
    if (lights) design.lamp = lights.lamp
    const {depth,height} = sizes[type]
    // 食卓は手前の椅子の前にも1.2m以上の通路を確保する。
    const offset = design.item === 'dining' ? -1.25 : -1.68
    const dz = type === 'compact' ? offset + design.dz*0.5 : design.dz + (depth-sizes.standard.depth)*0.6
    return { ...design, children, dz, type, depth, height, doorHeight: Math.min(2.85, height-0.3) }
  })
}
export type Design = ReturnType<typeof plan>[number]
