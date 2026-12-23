import { transparentWindows } from '../../config.ts'
import { bounds,rect,sides,type Side } from './shape.ts'
import type { SceneRoot } from '../../compile/scene.ts'
import type { OpeningSpec } from '../../compile/walls.ts'
import { color, validObjects, type RoomObject } from '../residence/tree.ts'

export type Pair = [number, number]
export { sides, type Side }
export type Area = { position: Pair, size: Pair }
type Opening = { area?: number, side: Side, offset?: number, width: number, height?: number, bottom?: number, exterior?: boolean, transparent?: boolean }
export type FloorPlan = {
  id?: string
  unit?: number
  floorHeight?: number
  wallThickness?: number
  slabThickness?: number
  rooms: {
    id: string
    position: Pair
    size?: Pair
    areas?: Area[]
    height?: number
    wall?: string
    doors?: Opening[]
    windows?: Opening[]
    objects?: RoomObject[]
  }[]
}

export type Hole = OpeningSpec & { area?: number, side: Side, kind: 'door' | 'window', exterior?: boolean, transparent?: boolean }
export type PlanRoom = {
  kind: 'room'
  id: string
  position: [number,number,number]
  size: Pair
  areas?: Area[]
  height: number
  wall: string
  openings: Hole[]
  children: RoomObject[]
}
export type PlanTree = Omit<SceneRoot<PlanRoom>,'children'> & {
  wallThickness: number
  slabThickness: number
  children: PlanRoom[]
}

function check(ok: unknown, path: string): asserts ok {
  if (!ok) throw new Error('Invalid floor plan: '+path)
}

const pair = (p: unknown): p is Pair => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
const positive = (v: number) => Number.isFinite(v) && v > 0

// JSON の平面図を編集可能な独立のツリーにする。隣室の判定はツリーの移動・変更後に行う。
export function floorPlanToTree(json: unknown): PlanTree {
  const plan = json as FloorPlan
  check(plan && Array.isArray(plan.rooms) && plan.rooms.length,'rooms')
  const { unit = 1, id = 'floorplan' } = plan
  check(typeof id === 'string' && id.trim(),'id')
  check(positive(unit),'unit')
  function metres(value: number | undefined, fallback: number, path: string) {
    if (value === undefined) return fallback
    check(positive(value),path)
    return value*unit
  }
  const wallThickness = metres(plan.wallThickness,0.2,'wallThickness')
  const slabThickness = metres(plan.slabThickness,0.15,'slabThickness')
  const height = metres(plan.floorHeight,3.2,'floorHeight')
  const ids = new Set<string>()
  const children = plan.rooms.map((r,i): PlanRoom => {
    check(r && typeof r.id === 'string' && r.id.trim() && !r.id.includes('/') && !ids.has(r.id),'rooms['+i+'].id')
    ids.add(r.id)
    check(pair(r.position),r.id+'.position')
    const scale = (p: Pair): Pair => [p[0]*unit,p[1]*unit]
    const dimension = (p: unknown) => {
      check(pair(p) && p.every(v=>v*unit>wallThickness),r.id+'.size')
      return scale(p)
    }
    let size: Pair, areas: Area[] | undefined
    if (r.areas !== undefined) {
      check(r.size===undefined && Array.isArray(r.areas) && r.areas.length,r.id+'.areas')
      areas = r.areas.map(a=>{
        check(a && pair(a.position),r.id+'.areas.position')
        return {position:scale(a.position),size:dimension(a.size)}
      })
      const b = bounds(areas.map(a=>rect(a.position,a.size)))
      size = [b.X-b.x,b.Z-b.z]
    } else size = dimension(r.size)
    check(r.wall === undefined || color(r.wall),r.id+'.wall')
    const objects = r.objects === undefined ? [] : r.objects
    check(validObjects(objects),r.id+'.objects')
    // daylight は residence 専用の固定窓を作る。平面図では windows の位置から採光する。
    check(!objects.some(o => o.kind === 'lighting' && o.lamp === 'daylight'),r.id+': use windows for daylight')
    function holes(kind: Hole['kind'], list: Opening[] = []): Hole[] {
      const path = r.id+'.'+kind+'s'
      check(Array.isArray(list),path)
      return list.map((h,j) => {
        const key = path+'['+j+']'
        check(h && sides.includes(h.side),key+'.side')
        check(h.area===undefined || (Number.isInteger(h.area) && h.area>=0 && h.area<(areas?.length ?? 1)),key+'.area')
        check(h.exterior === undefined || (kind === 'door' && typeof h.exterior === 'boolean'),key+'.exterior')
        check(h.transparent === undefined || (kind === 'window' && typeof h.transparent === 'boolean'),key+'.transparent')
        check(h.offset === undefined || Number.isFinite(h.offset),key+'.offset')
        check(positive(h.width),key+'.width')
        const bottom = h.bottom === undefined ? (kind === 'door' ? 0 : 1.05) : h.bottom*unit
        check((h.bottom === undefined || Number.isFinite(h.bottom)) &&
          (kind === 'door' ? bottom === 0 : bottom >= 0),key+'.bottom')
        // 旧 Building の東西壁では offset の正方向は北 (-Z)。
        const sign = h.side === 'east' || h.side === 'west' ? -1 : 1
        return { kind, side:h.side, ...(h.area===undefined ? {} : {area:h.area}), offset:(h.offset ?? 0)*unit*sign, width:h.width*unit, bottom,
          ...(kind==='window' ? {transparent:h.transparent ?? transparentWindows} : {}),
          ...(h.exterior ? {exterior:true} : {}),
          height:metres(h.height,kind === 'door' ? 2.15 : 1.05,key+'.height') }
      })
    }
    return { kind:'room', id:r.id, position:[r.position[0]*unit,0,r.position[1]*unit],
      size, ...(areas ? {areas} : {}), height:metres(r.height,height,r.id+'.height'),
      wall:r.wall ?? '#f3eee3', openings:[...holes('door',r.doors),...holes('window',r.windows)],
      children:structuredClone(objects) }
  })
  return { kind:'scene', id, position:[0,0,0], wallThickness, slabThickness, children }
}
