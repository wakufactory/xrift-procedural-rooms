import { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Button } from '../../render/EditButton.tsx'
import { Group, Matrix4, Vector3 } from 'three'
import type { Portal } from '../../compile/rooms.ts'
import type { Design } from './plan.ts'
import { compactItems, sizes } from './plan.ts'
import { furniture } from './furniture.ts'
import { lighting } from './lighting.ts'
import { maxRooms, type RoomEditor } from './edits.ts'

const items = Object.keys(furniture) as Design['item'][]
const lamps = Object.keys(lighting) as Design['lamp'][]
const types = Object.keys(sizes) as Design['type'][]
function next<T>(list: T[], value: T) {
  return list[(list.indexOf(value)+1) % list.length]
}

// 廊下で近くの番号札を見たときだけ、操作用の4枚を同じ壁に表示する。
export function RoomControls({ portals, designs, editor }: {
  portals: Portal[], designs: Design[], editor: RoomEditor
}) {
  const root = useRef<Group>(null)
  const [selected,setSelected] = useState(0)
  const eye = useMemo(() => new Vector3(),[])
  const forward = useMemo(() => new Vector3(),[])
  const inverse = useMemo(() => new Matrix4(),[])
  const doors = useMemo(() => portals.filter(p => p.axis === 2).map(p => ({
    number: Number(p.to.slice(5)), sign: p.sign,
    y: p.min[1], x: (p.min[0]+p.max[0])/2 - p.sign*2.12, z: p.min[2]-p.sign*0.22,
  })),[portals])
  useFrame(({camera}) => {
    if (!root.current) return
    root.current.worldToLocal(camera.getWorldPosition(eye))
    let target = 0, best = 4.5 ** 2
    // 視線の先にある壁を優先。近い側の背後のボタンを選ばない。
    const direction = camera.getWorldDirection(forward)
      .transformDirection(inverse.copy(root.current.matrixWorld).invert())
    for (const door of doors) {
      const distanceFromWall = (door.z-eye.z)*door.sign+0.02
      if (distanceFromWall < 0 || distanceFromWall > 3.6) continue
      if (eye.y < door.y || eye.y > door.y+3.6) continue
      const dx = door.x-eye.x, dz = door.z-eye.z
      const distance = dx*dx+dz*dz
      if (distance < best && dx*direction.x+dz*direction.z > 0 && door.sign*direction.z > 0) {
        target = door.number
        best = distance
      }
    }
    if (target !== selected) setSelected(target)
  })
  const door = doors.find(d => d.number === selected)
  const d = designs[selected-1]
  if (!door || !d) return <group ref={root} />
  const lamp = d.children.find(o => o.kind === 'lighting')?.lamp
  const item = d.children.find(o => o.kind === 'furniture')?.item
  const availableItems = d.type === 'compact' ? items.filter(item => compactItems.includes(item)) : items
  const availableTypes = !item || compactItems.includes(item) ? types : types.filter(t => t !== 'compact')
  return <group ref={root}>
    <group key={selected} position={[door.x,door.y+1.19,door.z]} rotation={[0,door.sign > 0 ? Math.PI : 0,0]}>
      <Button prefix="residence" id="lamp" y={0} text="照明を変更" press={() => editor.change(selected,{lamp: lamp ? next(lamps,lamp) : lamps[0]})} />
      <Button prefix="residence" id="item" y={-0.21} text="家具を変更" press={() => editor.change(selected,{item: item ? next(availableItems,item) : availableItems[0]})} />
      <Button prefix="residence" id="size" y={-0.42} text="広さを変更" press={() => editor.change(selected,{type: next(availableTypes,d.type)})} />
      <Button prefix="residence" id="add" y={-0.63} text={editor.count < maxRooms ? '＋ '+(editor.count+1)+'号室' : '追加上限'} press={() => editor.add()} />
    </group>
  </group>
}
