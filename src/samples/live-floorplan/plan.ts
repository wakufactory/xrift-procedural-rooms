import { transparentWindows } from '../../config.ts'
import { garden } from './garden.ts'
import bay from './bay.json' with {type:'json'}
import additions from './additions.json' with {type:'json'}
import type { Box } from '../../compile/space.ts'
import type { RoomObject } from '../residence/tree.ts'
import type { FloorPlan } from '../floorplan/tree.ts'
import { compileWorldUpdate, type CompiledPlan } from '../floorplan/compile.ts'
import { worldToTree, type WorldPlan } from '../floorplan/world.ts'

// bay.json は単独でも間取りエディターで開ける。各室の入力はこの原型と小さな共有状態から作る。
const template = bay as FloorPlan
const [hall,room] = template.rooms
const width = hall.size![0]
const wallColors = ['#e1d7c3','#bcd2cb','#d9c4b8','#bccddd']
const fabrics = ['#346969','#ac6137','#465687','#8f494a']
export const maxRooms = 12
export const items = ['lounge','dining','studio','bedroom','tea','piano','empty'] as const
export const lamps = ['pendant','track','split','cascade','border','parallel','canopy'] as const
export const extraLabels = ['＋ 植物','＋ 飾り台','＋ フロア灯','小物を片付ける']

type Choices = {item:typeof items[number], lamp:typeof lamps[number], extras:number, transparent?:boolean}
export type LivePlanState = Choices[]
export type PlanAction = 'item' | 'lamp' | 'extra' | 'window' | 'add'
export const roomId = (n:number) => 'studio/1F/room-'+n
const hallId = (n:number) => 'studio/1F/hall-'+n

export function isTransparent(d:Choices) {
  return d.transparent ?? room.windows![0].transparent ?? transparentWindows
}

function defaults(i:number): Choices {
  return {item:items[i%(items.length-1)],lamp:lamps[i%lamps.length],extras:0}
}
export function initialPlanState(count = 2): LivePlanState {
  const length = Number.isInteger(count) ? Math.max(1,Math.min(count,maxRooms)) : 2
  return Array.from({length},(_,i)=>defaults(i))
}
export function validPlanState(data: unknown): data is LivePlanState {
  return Array.isArray(data) && data.length>=1 && data.length<=maxRooms &&
    data.every(d=>d && Object.keys(d).length===(typeof d.transparent==='boolean' ? 4 : 3) && items.includes(d.item) && lamps.includes(d.lamp)
      && Number.isInteger(d.extras) && d.extras>=0 && d.extras<=additions.length)
}

// 増築位置と変更対象の在室チェックは送信側で行い、全端末は同じ状態から決定的に組み立てる。
export function editPlan(state:LivePlanState,n:number,action:PlanAction) {
  const d = state[n-1]
  if (!d || !Number.isInteger(n)) return 'invalid'
  if (action==='add') {
    if (n!==state.length) return 'invalid'
    if (n>=maxRooms) return 'limit'
    return [...state,defaults(n)]
  }
  const next = state.slice()
  if (action==='extra') next[n-1]={...d,extras:(d.extras+1)%(additions.length+1)}
  else if (action==='window') next[n-1]={...d,transparent:!isTransparent(d)}
  else if (action==='lamp') next[n-1]={...d,lamp:lamps[(lamps.indexOf(d.lamp)+1)%lamps.length]}
  else if (action==='item') next[n-1]={...d,item:items[(items.indexOf(d.item)+1)%items.length]}
  else return 'invalid'
  return next
}

export function liveWorldPlan(state: LivePlanState): WorldPlan {
  const rooms: FloorPlan['rooms'] = []
  state.forEach(({item,lamp,extras},i)=>{
    const offset = width*i
    // 屋外ドアは入口の廊下だけ。東壁の開口を足すとコンパイラが次の廊下の西壁も開ける。
    const doors = hall.doors!.filter(d=>!d.exterior || i===0)
    if (i+1<state.length) doors.push({side:'east',width:2.8,height:2.65})
    rooms.push({...hall,id:'hall-'+(i+1),position:[hall.position[0]+offset,hall.position[1]],doors})
    const objects: RoomObject[] = []
    for (const node of room.objects!) {
      if (node.kind==='lighting') objects.push({...node,lamp})
      else if (node.kind!=='furniture') objects.push(node)
      else if (item!=='empty') objects.push({...node,item,fabric:fabrics[i%fabrics.length]})
    }
    objects.push(...additions.slice(0,extras) as RoomObject[])
    rooms.push({...room,id:'room-'+(i+1),position:[room.position[0]+offset,room.position[1]],
      windows:room.windows!.map(w=>({...w,transparent:isTransparent(state[i])})),
      wall:wallColors[i%wallColors.length],objects})
  })
  return {id:'live-floorplan',buildings:[{id:'studio',position:[0,0,0],
    floors:[{id:'1F',position:[0,0,0],plan:{...template,rooms}}]}]}
}

let trees: ReturnType<typeof garden> | undefined
export function compileLivePlan(state: LivePlanState,previous?: CompiledPlan) {
  const built = compileWorldUpdate(worldToTree(liveWorldPlan(state)),previous)
  state.forEach((_,i)=>{
    const entry = built.entries.get(hallId(i+1))!
    if (previous?.entries.get(hallId(i+1))?.room===entry.room) return
    entry.room.local!.space.signs.push({text:String(i+1).padStart(2,'0'),fontSize:0.33,
      color:'#24504c',position:[1.8,1.92,-hall.size![1]/2+template.wallThickness!/2+0.012],yaw:0})
  })
  // このサンプルでは室数と透明窓のある部屋が一致すれば、外装を再利用できる。
  trees ??= garden(maxRooms,width,room.position[1]-room.size![1]/2)
  const old=previous?.floor.exterior
  const windows=built.floor.exterior!.windows
  if (old && previous.floor.rooms.length===built.floor.rooms.length &&
      old.windows.length===windows.length && windows.every((w,i)=>w.from===old.windows[i].from)) {
    built.floor.exterior=old
  } else {
    const outside=built.floor.exterior!.space
    outside.faces.push(...trees.faces)
    outside.colliders.push(...trees.colliders)
  }
  built.floor.colliders.push(...trees.colliders)
  return built
}

// 新しい壁や家具が、屋外を歩いている人と重ならないように次の2区画を調べる。
export function nextBay(count:number): {bounds:Box}[] {
  return [hall,room].map(r=>{
    const x = r.position[0]+width*count, z = r.position[1]
    const [w,d] = r.size!
    return {bounds:{min:[x-w/2,0,z-d/2],max:[x+w/2,r.height ?? template.floorHeight!,z+d/2]}}
  })
}
