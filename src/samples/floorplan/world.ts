import type { Vec } from '../../compile/space.ts'
import { floorPlanToTree, sides, type FloorPlan, type Pair, type PlanTree, type Side } from './tree.ts'

export type StairSpec = {
  id: string, from: string, to: string, position: Vec, size: Pair, side: Side
}
export type BuildingSpec = {
  floors: { id: string, position: Vec, plan: string | FloorPlan }[]
  stairs?: StairSpec[]
}
export type WorldPlan = {
  id?: string
  ground?: {size: Pair}
  plans?: Record<string,BuildingSpec | FloorPlan>
  buildings: ({id: string,position: Vec,rotation?: number} & (BuildingSpec | {plan: string}))[]
}
export type FloorTree = Omit<PlanTree,'kind'> & {kind:'floor'}
export type BuildingTree = {
  kind:'building', id:string, position: Vec, rotation:number, children:FloorTree[], stairs: StairSpec[]
}
export type WorldTree = {
  kind:'world', id:string, position:Vec, children:BuildingTree[], ground?: {size:Pair}
}

function check(ok: unknown,path: string): asserts ok {
  if (!ok) throw Error('Invalid world: '+path)
}
const position = (v: unknown): v is Vec => Array.isArray(v) && v.length===3 && v.every(Number.isFinite)
const pair = (v: unknown): v is Pair => Array.isArray(v) && v.length===2 && v.every(x=>Number.isFinite(x)&&x>0)
function unique(nodes: {id:string}[],key:string) {
  const ids = new Set()
  check(Array.isArray(nodes)&&nodes.length,key)
  for (const n of nodes) {
    check(n && typeof n.id==='string' && n.id.trim() && !n.id.includes('/') && !ids.has(n.id),key+'.id')
    ids.add(n.id)
  }
}

// 参照先は登録したJSONのみ。ツリー化するたびに複製し、同じ設計を別々に編集できる。
export function worldToTree(input: unknown, files: Record<string,unknown> = {}): WorldTree {
  const w = input as WorldPlan
  if (w?.plans) files = {...files,...w.plans}
  function resolve(value: unknown) {
    if (typeof value !== 'string') return value
    check(Object.prototype.hasOwnProperty.call(files,value),'unknown plan '+value)
    return files[value]
  }
  check(w && (w.id===undefined || typeof w.id==='string'), 'id')
  check(w.ground===undefined || pair(w.ground?.size),'ground.size')
  unique(w.buildings,'buildings')
  const children = w.buildings.map((b): BuildingTree=>{
    const {id,rotation=0} = b
    check(position(b.position) && b.position[1]===0 && Number.isInteger(rotation/90),id+'.position/rotation')
    const spec = ('plan' in b ? resolve(b.plan) : b) as BuildingSpec
    unique(spec?.floors,id+'.floors')
    const levels = spec.floors.map((f): FloorTree=>{
      check(position(f.position)&&f.position[1]>=0,id+'/'+f.id+'.position')
      const t = floorPlanToTree(resolve(f.plan))
      return {...t,kind:'floor',id:f.id,position:[...f.position]}
    })
    const stairs = spec.stairs ?? []
    check(Array.isArray(stairs),id+'.stairs')
    unique([...levels,...stairs],id+'.children')
    for (const s of stairs)
      check(position(s.position) && pair(s.size) && sides.includes(s.side),id+'/'+s.id)
    return {kind:'building',id,rotation:((rotation%360)+360)%360,position:[...b.position],children:levels,stairs:structuredClone(stairs)}
  })
  return {kind:'world',id:w.id ?? 'world',position:[0,0,0],children,ground:structuredClone(w.ground)}
}

export function singleBuilding(plan: PlanTree): WorldTree {
  return {kind:'world',id:'world',position:plan.position,children:[
    {kind:'building',id:'building',position:[0,0,0],rotation:0,stairs:[],
      children:[{...plan,kind:'floor',position:[0,0,0]}]},
  ]}
}
