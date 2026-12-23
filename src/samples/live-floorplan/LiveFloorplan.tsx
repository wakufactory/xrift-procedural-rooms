import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { useInstanceState } from '@xrift/world-components'
import { Group, Vector3 } from 'three'
import type { Floor } from '../../compile/rooms.ts'
import { Button } from '../../render/EditButton.tsx'
import { useOccupied } from '../../runtime/useOccupied.ts'
import type { CompiledPlan } from '../floorplan/compile.ts'
import type { EditResult } from '../../runtime/editing.ts'
import { compileLivePlan, editPlan, extraLabels, initialPlanState, isTransparent, maxRooms, nextBay, roomId, validPlanState,
  type LivePlanState, type PlanAction } from './plan.ts'

export function LiveFloorplan({count,controls,children}: {
  count?:number,controls:boolean,children:(floor:Floor)=>ReactNode
}) {
  const root = useRef<Group>(null)
  const occupied = useOccupied(root)
  const initial = useMemo(()=>initialPlanState(count),[count])
  const [shared,share] = useInstanceState<LivePlanState>('live-floorplan-v1',initial)
  const state = validPlanState(shared) ? shared : initial
  const previous = useRef<CompiledPlan | undefined>(undefined)
  const built = useMemo(()=>compileLivePlan(state,previous.current),[state])
  const latest = useRef(state)
  useLayoutEffect(()=>{
    previous.current=built
    latest.current=state
  },[built,state])

  function send(n:number,action:PlanAction): EditResult {
    const next = editPlan(latest.current,n,action)
    if (typeof next==='string') return next
    const room = built.entries.get(roomId(n))?.room
    if (!room) return 'invalid'
    if (action==='add' ? occupied(nextBay(n)) : (action==='item' || action==='extra') && occupied([room])) return 'occupied'
    latest.current=next
    share(next)
    return 'ok'
  }

  return <group ref={root}>
    {children(built.floor)}
    {controls && <Controls state={state} floor={built.floor} send={send} />}
  </group>
}

// 入口の右に番号を常設し、現在いる廊下だけに操作用メッシュを置く。
function Controls({state,floor,send}:{
  state: LivePlanState,floor:Floor,send:(n:number,action:PlanAction)=>EditResult
}) {
  const root=useRef<Group>(null)
  const eye=useMemo(()=>new Vector3(),[])
  const [selected,setSelected]=useState(0)
  const panels=useMemo(()=>floor.rooms.flatMap(r=>{
    const sign=r.local!.space.signs[0]
    if (!sign) return []
    return [{n:Number(sign.text),bounds:r.bounds,position:new Vector3().fromArray(r.position!).add(
      new Vector3().fromArray(sign.position))}]
  }),[floor])
  useFrame(({camera})=>{
    if (!root.current) return
    root.current.worldToLocal(camera.getWorldPosition(eye))
    const current=panels.find(({bounds:{min,max}})=>eye.x>=min[0] && eye.x<max[0] &&
      eye.z>=min[2] && eye.z<=max[2] && eye.y>=min[1] && eye.y<=max[1])?.n ?? 0
    if (current!==selected) setSelected(current)
  })
  const panel=panels.find(p=>p.n===selected)
  const choice=state[selected-1]
  function button(id:PlanAction,y:number,text:string) {
    return <Button prefix="live-floorplan" id={id} text={text} y={y} press={()=>send(selected,id)} />
  }
  return <group ref={root}>
    {panel && choice && <group key={selected} position={panel.position}>
      {button('item',-0.33,choice.item==='empty' ? '＋ 家具' : '家具を変更')}
      {button('lamp',-0.56,'照明を変更')}
      {button('extra',-0.79,extraLabels[choice.extras])}
      {button('window',-1.02,isTransparent(choice) ? '窓を不透明に' : '窓を透明に')}
      {selected===state.length && selected<maxRooms && button('add',-1.25,'＋ '+(selected+1)+'号室')}
    </group>}
  </group>
}
