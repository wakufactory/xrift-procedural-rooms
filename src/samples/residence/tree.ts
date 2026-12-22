import type { ObjectNode, RoomNode } from '../../compile/objectTree.ts'
import type { Vec } from '../../compile/space.ts'
import { furniture } from './furniture.ts'
import { lighting } from './lighting.ts'
import type { Design, Size } from './plan.ts'

type Furniture = { kind: 'furniture', item: keyof typeof furniture, fabric: string }
type Lighting = { kind: 'lighting', lamp: keyof typeof lighting }
type Content = Furniture | Lighting
  | { kind: 'group' }
  | { kind: 'table', size: Vec, color: string }
  | { kind: 'chair', color: string, direction?: 1 | -1 }
  | { kind: 'plant', height: number }
  | { kind: 'vase' | 'cup', color: string }
  | { kind: 'box', size: Vec, color: string, collision?: boolean, shadow?: boolean }
  | { kind: 'pointLight', power: Vec }

export type RoomObject = ObjectNode<Content>
export type RoomTree = RoomNode<Content> & { type: Size, wall: string }

export function roomTree(number: number, design: Design): RoomTree {
  return { kind: 'room', id: 'room-'+number, type: design.type, wall: design.wall, children: design.children }
}

export function presets({lamp,item,fabric}: {lamp: Lighting['lamp'],item: Furniture['item'],fabric: string}): RoomObject[] {
  return [{id:'lighting',kind:'lighting',lamp}, {id:'furniture',kind:'furniture',item,fabric}]
}

export const color = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
export const own = (obj: object, key: unknown) =>
  typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key)

function vector(v: unknown, min: number, max: number): v is Vec {
  return Array.isArray(v) && v.length === 3 && [0,1,2].every(i => Number.isFinite(v[i]) && v[i]>=min && v[i]<=max)
}

// 共有状態の受信時にも検査する。再帰やジオメトリを無制限に増やさない。
export function validObjects(objects: RoomObject[]) {
  const ids = new Set<string>()
  const slots = new Set<string>()
  function list(nodes: RoomObject[], depth: number): boolean {
    if (!Array.isArray(nodes) || nodes.length > 64) return false
    for (const node of nodes) if (!valid(node,depth)) return false
    return true
  }
  function valid(node: RoomObject, depth: number): boolean {
    if (!node || typeof node !== 'object' || depth > 8 || ids.size >= 64 ||
        typeof node.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(node.id) || ids.has(node.id)) return false
    ids.add(node.id)
    if (node.position !== undefined && !vector(node.position,-12,12)) return false
    if (node.children !== undefined && !list(node.children,depth+1)) return false
    function fields(...allowed: string[]) {
      return Object.keys(node).every(k => ['id','kind','position','children',...allowed].includes(k))
    }
    switch (node.kind) {
      // セットは室寸法に追従する。窓や奥壁が重複しないよう直下に各1セットまで。
      case 'lighting':
      case 'furniture':
        if (depth !== 1 || (node.kind === 'lighting' && node.lamp === 'daylight' && node.position) || slots.has(node.kind)) return false
        slots.add(node.kind)
        return node.kind === 'lighting' ? fields('lamp') && own(lighting,node.lamp)
          : fields('item','fabric') && own(furniture,node.item) && color(node.fabric)
      case 'group': return fields()
      case 'chair': return fields('color','direction') && color(node.color) &&
        (node.direction === undefined || node.direction === 1 || node.direction === -1)
      case 'plant': return fields('height') && Number.isFinite(node.height) && node.height > 0.54 && node.height <= 8
      case 'vase':
      case 'cup': return fields('color') && color(node.color)
      case 'box':
      case 'table':
        if (!vector(node.size,0.001,12) || !color(node.color)) return false
        if (node.kind === 'table') return fields('size','color') && node.size.every(v => v >= 0.2)
        return fields('size','color','collision','shadow') &&
          [node.collision,node.shadow].every(flag => flag === undefined || typeof flag === 'boolean')
      case 'pointLight': return fields('power') && vector(node.power,0,100)
      default: return false
    }
  }
  return list(objects,1)
}
