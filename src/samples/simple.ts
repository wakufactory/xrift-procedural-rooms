import { Builder, type Emitter } from '../compile/space.ts'
import { placeRoom, scenePositions, shiftBox, shiftLight, subtract } from '../compile/scene.ts'
import type { Floor, Room } from '../compile/rooms.ts'
import { hallHeight, interior, ivory, numberPlate, surfaces } from './residence/interior.ts'
import { buildObjects } from './residence/objects.ts'
import { sizes } from './residence/plan.ts'
import { presets } from './residence/tree.ts'
import type { SceneTree } from './residence/scene.ts'

// 廊下の両側に1室ずつ。各室の position は入口中央の床を指す。
export function simple(): Floor {
  const hallId = 'hall-1'
  const scene: SceneTree = {
    kind:'scene', id:'simple', position:[0,0,0], children:[
      {kind:'hall', id:hallId, position:[0,0,0]},
      {kind:'room', id:'room-1', position:[0,0,-0.2], type:'standard', wall:'#b8cccd',
        children:presets({item:'lounge',lamp:'daylight',fabric:'#326465'})},
      {kind:'room', id:'room-2', position:[0,0,3.8], type:'standard', wall:'#e8c2a4',
        children:presets({item:'dining',lamp:'pendant',fabric:'#955036'})},
    ],
  }
  const positions = scenePositions(scene)
  const floor: Floor = {scene,rooms:[],portals:[],colliders:[]}
  const hall = section(0,3.6,hallHeight)
  hall.solid([-3.45,-0.2,-0.2],[3.45,0,3.8])
  hall.face([-1.8,3.55,1.72],[1.8,3.55,1.88],-2,'#fff9e9','unlit')
  const strip: Emitter = {kind:'strip', position:[0,3.5,1.8], span:[3.6,0,0], power:[6,6,6]}
  hall.space.lights.push(strip)
  hall.face([3.44,0.95,1.05],[3.44,2.45,2.55],-1,'#ffffff','print')
  const origin = positions.get(hallId)!
  const locals: Room[] = [
    {id:hallId, bounds:{min:[-3.45,0,-0.2],max:[3.45,hallHeight,3.8]}, space:hall.space},
  ]

  for (const node of scene.children) {
    if (node.kind !== 'room') continue
    const position = positions.get(node.id)!
    const entry = subtract(position,origin)
    const side = entry[2]<0 ? -1 : 1
    const {depth,height} = sizes[node.type]
    const z0 = Math.min(0,side*depth), z1 = Math.max(0,side*depth)
    const room = section(z0,z1,height)
    room.solid([-3.45,-0.2,z0],[3.45,0,z1])

    // 共通の入口壁を一度だけ作り、室内を向いた面を部屋の座標系に移す。
    const door = new Builder()
    const doorHeight = Math.min(2.85,height-0.3)
    door.wall('z',entry[2]-side*0.1,-3.45,3.45,hallHeight,[-3,3],ivory,
      [{offset:0,width:3.4,height:doorHeight}])
    const inverse = subtract(origin,position)
    for (const face of door.space.faces) {
      if (face.normal === 3*side) room.space.faces.push(shiftBox(face,inverse))
      else hall.space.faces.push(face)
    }
    hall.space.colliders.push(...door.space.colliders)
    hall.space.blockers.push(...door.space.blockers)
    room.space.blockers.push(...door.space.blockers.map(box=>shiftBox(box,inverse)))
    hall.face([-1.7,0,side<0 ? -0.2 : 3.6],[1.7,0,side<0 ? 0 : 3.8],2,'#cec6b7','stone')
    numberPlate(hall,0,side,Number(node.id.slice(5)),side<0 ? '#326465' : '#955036')
    floor.portals.push(shiftBox({from:hallId,to:node.id,axis:2,sign:side,
      min:[-1.7,0,0],max:[1.7,doorHeight,0]},position))

    buildObjects(interior(room,0,0,side,depth,height),node)
    const primary = room.space.lights[0]
    if (primary) hall.space.lights.push(shiftLight({...primary,span:undefined},entry))
    room.space.lights.push(shiftLight(strip,inverse))
    locals.push({id:node.id,bounds:{min:[-3.45,0,z0],max:[3.45,height,z1]},space:room.space})
  }
  // 描画とベイクはローカル、歩行用の箱は建物座標で扱う。
  for (const local of locals) {
    const position = positions.get(local.id)!
    local.stoneOrigin = position
    floor.rooms.push(placeRoom(local,position))
    for (const box of local.space.colliders) floor.colliders.push(shiftBox(box,position))
  }
  return floor
}

// 各区画の床・天井と左右の壁。室内の奥壁と窓は buildObjects が作る。
function section(z0: number, z1: number, height: number) {
  const b = new Builder()
  surfaces(b,-3.45,3.45,z0,z1,height)
  b.solid([-3.45,height,z0],[3.45,height+0.2,z1])
  b.wall('x',-3.55,z0,z1,height,[1],ivory)
  b.wall('x',3.55,z0,z1,height,[-1],ivory)
  return b
}
