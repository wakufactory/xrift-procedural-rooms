import { scenePositions, shiftBox, type SceneGroup, type SceneRoot, type Transform } from '../../compile/scene.ts'
import type { Box, Vec } from '../../compile/space.ts'
import { hallHeight } from './interior.ts'
import { stairBounds, storeyHeight } from './stairs.ts'
import { roomTree, type RoomTree } from './tree.ts'
import { sizes, type Design } from './plan.ts'

type Service = Transform & { kind:'hall'|'stairs' }
type Slot = Service | (Transform & {kind:'room'})
export type Layout = SceneRoot<Slot>
export type SceneNode = Service | (Transform & RoomTree)
export type SceneTree = SceneRoot<SceneNode>
export type SceneGroupNode = SceneGroup<SceneNode>

export const wingLength = 21.3
export const roomSide = (number: number) => (number-1)%6 < 3 ? -1 : 1

export function roomBounds({height,depth}: Design): Box {
  return {min:[-3.45,0,-depth/2],max:[3.45,height,depth/2]}
}

// 保存する Layout は廊下との接合点を保持する。公開する SceneTree は床中央を原点にする。
function roomCenter([x,y,z]: Vec, n: number, depth: number): Vec {
  return [x,y,z+roomSide(n)*depth/2]
}

export function hallBounds(last: boolean): Box {
  return {min:[-7,0,-0.2],max:[last ? 14.1 : 14.3,hallHeight,3.8]}
}

// 共有状態を受け取った段階で、家具やメッシュを作らずに区画の内側の重なりを調べる。
export function fitsLayout(layout: Layout, designs: Design[]) {
  const positions = scenePositions(layout)
  const boxes: Box[] = []
  for (const [id,position] of positions) {
    const n = Number(id.split('-')[1])
    // 奇数階は2つ目、偶数階は1つ目の廊下が右端。1区画しかない階は常に右端。
    const last = n%4===2 || n%4===3 || (n%2===1 && !positions.has('hall-'+(n+1)))
    const center = id.startsWith('room-') ? roomCenter(position,n,designs[n-1].depth) : position
    const local = id.startsWith('room-') ? roomBounds(designs[n-1])
      : id.startsWith('stairs-') ? stairBounds(n-1) : hallBounds(last)
    const {min,max} = shiftBox(local,center)
    if (boxes.some(b => min.every((x,i) => x<b.max[i]-1e-6 && max[i]>b.min[i]+1e-6))) return false
    boxes.push({min,max})
  }
  return true
}

// 接合位置は入口の床中央。廊下は照明列の基準点、階段は下側入口の端。
export function defaultLayout(count: number, stacked = true): Layout {
  const root: Layout = {kind:'scene',id:'residence',position:[0,0,0],children:[]}
  const step = stacked ? 12 : count
  for (let start=0; start<count; start+=step) {
    const level = start/step, reverse = level%2 === 1
    const group: SceneGroup<Slot> = {kind:'group',id:'floor-'+(level+1),position:[0,level*storeyHeight,0],children:[]}
    root.children.push(group)
    for (let i=0; i<Math.min(count-start,step); i++) {
      const wing = Math.floor(i/6), x = (reverse ? 1-wing : wing)*wingLength
      if (!(i%6)) group.children.push({kind:'hall',id:'hall-'+(level*2+wing+1),position:[x,0,0]})
      const number = start+i+1
      group.children.push({kind:'room',id:'room-'+number,
        position:[x+(i%3-0.5)*7.1,0,roomSide(number)<0 ? -0.2 : 3.8]})
    }
    if (start+step<count) group.children.push({kind:'stairs',id:'stairs-'+(level+1),
      position:[reverse ? -7 : wingLength+14.1,0,0]})
  }
  return root
}

export function sceneTree(designs: Design[], layout = defaultLayout(designs.length)): SceneTree {
  function expand(node: SceneGroup<Slot> | Slot): SceneGroupNode | SceneNode {
    if (node.kind === 'group') return {...node,children:node.children.map(expand)}
    if (node.kind !== 'room') return node
    const n = Number(node.id.slice(5))
    return {...roomTree(n,designs[n-1]),position:roomCenter(node.position,n,designs[n-1].depth)}
  }
  return structuredClone({...layout,children:layout.children.map(expand)})
}

// 通信するのは配置と変更された室内の差分だけ。未知の参照や循環、過剰な深さを拒否する。
export function readLayout(input: SceneTree | Layout, count: number, onRoom?: (tree: RoomTree) => void): Layout {
  const ids = new Set<string>()
  const expected = new Map<string,string>()
  const defaults = defaultLayout(count)
  for (const level of defaults.children) if (level.kind === 'group') {
    expected.set(level.id,level.kind)
    for (const slot of level.children) expected.set(slot.id,slot.kind)
  }
  function transform(node: Transform): Transform {
    const {id,position:p} = node
    if (!onRoom && Object.keys(node).some(k=>!['id','position','kind','children'].includes(k)))
      throw new Error('Unexpected layout field')
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id) || ids.has(id) || ids.size >= 128 ||
        !Array.isArray(p) || p.length!==3 || ![0,1,2].every(i=>Number.isFinite(p[i]) && Math.abs(p[i])<=1000))
      throw new Error('Invalid scene transform')
    ids.add(id)
    return {id,position:[...p] as Vec}
  }
  function children(nodes: (SceneNode | Slot | SceneGroupNode | SceneGroup<Slot>)[], depth: number): Layout['children'] {
    if (!Array.isArray(nodes) || depth>8 || nodes.length>128) throw new Error('Invalid scene group')
    return nodes.map(node => {
      const base = transform(node)
      const kind = node.kind
      if (expected.has(node.id) ? expected.get(node.id)!==kind : kind!=='group' || /^(room|hall|stairs|floor)-/.test(node.id))
        throw new Error('Unknown scene node')
      expected.delete(node.id)
      if (kind==='group') return {...base,kind,children:children(node.children,depth+1)}
      if (kind==='room' && onRoom) {
        const room = node as RoomTree
        onRoom(room)
        const n = Number(node.id.slice(5))
        const depth = sizes[room.type].depth
        base.position = roomCenter(base.position,n,-depth)
        // 壁芯の浮動小数誤差だけで配置の差分を送らない。
        base.position[2] = Number(base.position[2].toFixed(10))
      } else if ('children' in node) throw new Error('Unexpected children')
      return {...base,kind}
    })
  }
  if (input.kind!=='scene' || input.id!==defaults.id) throw new Error('Invalid root')
  const layout: Layout = {...transform(input),kind:'scene',children:children(input.children,1)}
  if (expected.size) throw new Error('Missing scene nodes')
  return layout
}

// 増築時に既存の階の移動・ユーザー追加グループを保持する。
export function extendLayout(layout: Layout, count: number) {
  const next = structuredClone(layout)
  const groups = new Map<string,SceneGroup<Slot>>()
  const ids = new Set<string>()
  function collect(parent: Layout | SceneGroup<Slot>) {
    for (const child of parent.children) {
      ids.add(child.id)
      if (child.kind === 'group') { groups.set(child.id,child); collect(child) }
    }
  }
  collect(next)
  for (const level of defaultLayout(count).children) if (level.kind === 'group') {
    const target = groups.get(level.id)
    if (!target) next.children.push(level)
    else target.children.push(...level.children.filter(c => !ids.has(c.id)))
  }
  return next
}
