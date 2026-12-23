import { Builder, type Box, type Emitter, type Normal, type Vec } from '../../compile/space.ts'
import type { Floor, Room } from '../../compile/rooms.ts'
import { buildObjects } from './objects.ts'
import { roomTree } from './tree.ts'
import { glow, hallHeight, interior, iron, ivory, numberPlate, surfaces } from './interior.ts'
import { plan, type Design } from './plan.ts'
import { connectStairs, stairEntrance } from './stairs.ts'
import { add, placeRoom, same, scenePositions, shiftBox, shiftLight, shiftSpace, subtract } from '../../compile/scene.ts'
import { defaultLayout, hallBounds, roomBounds, sceneTree, wingLength as length, type Layout, type SceneTree } from './scene.ts'

const wingColors = ['#326465', '#955036', '#40547b', '#74613d']

function near(box: Box, bounds: Box) {
  return box.min.every((v, i) => v <= bounds.max[i]+0.7 && box.max[i] >= bounds.min[i]-0.7)
}

export function residence(seed: number): Floor {
  return compileResidence(plan(seed)).floor
}

// 部屋と廊下で別々の入力を比較し、再利用できる区画は同じ参照で返す。
type Entry = { key: string, room: Room, primary?: Emitter }
export type Residence = { floor: Floor, entries: Map<string, Entry>, scene: SceneTree }

type CompileOptions = { previous?: Residence, stacked?: boolean, layout?: Layout }

export function compileResidence(designs: Design[], options: CompileOptions = {}): Residence {
  const { previous, stacked = true, layout } = options
  if (!designs.length) throw new Error('At least one room is required')
  const nominal = defaultLayout(designs.length,stacked)
  const scene = sceneTree(designs,layout ?? nominal)
  const positions = scenePositions(scene)
  const slots = layout ? scenePositions(sceneTree(designs,nominal)) : positions
  const offset = (id: string) => subtract(positions.get(id)!,slots.get(id)!)
  // 規定の接合位置から片側だけが移動した開口は両側とも壁に戻す。
  const linked = (a: string,b: string) => same(offset(a),offset(b))
  // 編集・同期用の階グループを保ったまま、描画ツリーには建物と階の種類を付ける。
  const building = {kind:'building' as const,id:'residence',position:scene.position,
    children:scene.children.map(n=>n.kind==='group' && n.id.startsWith('floor-') ? {...n,kind:'floor' as const} : n)}
  const floor: Floor = { scene:{kind:'scene',id:'world',position:[0,0,0],children:[building]}, rooms: [], portals: [], colliders: [], ramps: [] }
  const entries = new Map<string, Entry>()
  function register(key: string, local: Room, primary?: Emitter) {
    // 初期配置で廊下と目地を合わせ、その後は区画と一緒に柄を動かす。
    local.stoneOrigin ??= slots.get(local.id)
    const position = positions.get(local.id)!
    const room = placeRoom(local,position,previous?.entries.get(local.id)?.room)
    entries.set(local.id,{key,room,primary})
    floor.rooms.push(room)
    for (const box of local.shell ?? []) floor.colliders.push(shiftBox(box,position))
    for (const box of local.space.colliders) floor.colliders.push(shiftBox(box,position))
  }
  const perLevel = stacked ? 12 : designs.length
  for (let start = 0; start < designs.length; start += perLevel) {
    const level = start/perLevel
    const above = start+perLevel < designs.length
    const part = compileLevel(designs.slice(start,start+perLevel),previous,level,above,linked)
    for (const {key,room,primary} of part.rooms) register(key,room,primary)
    for (const p of part.portals) {
      const hall = slots.get(p.from)!
      floor.portals.push(shiftBox(p,subtract(positions.get(p.from)!,[hall[0],0,0])))
    }
    if (above) {
      const id = 'stairs-'+(level+1), position = positions.get(id)!
      const lower = linked('hall-'+(level*2+2),id), upper = linked(id,'hall-'+(level*2+3))
      const key = JSON.stringify([id,lower,upper])
      const old = previous?.entries.get(id)
      const stair = connectStairs(level,lower,upper,old?.key===key ? old.room.local : undefined)
      register(key,stair.room)
      floor.portals.push(...stair.portals.map(p => shiftBox(p,position)))
      floor.ramps!.push(...stair.ramps.map(r => ({...r,position:add(r.position,position)})))
    }
  }
  return { floor, entries, scene }
}

function compileLevel(designs: Design[], previous: Residence | undefined,
  level: number, above: boolean, linked: (a:string,b:string) => boolean) {
  const wings = Math.ceil(designs.length / 6)
  // 偶数階は奥側から手前へ増築する。次の廊下を追加しても既存室は動かさない。
  const reverse = level%2 === 1
  const first = reverse ? 2-wings : 0
  const indexOf = (wing: number) => level*2 + (reverse ? wings-1-wing : wing)
  const hallId = (wing: number) => 'hall-' + (indexOf(wing)+1)
  const originX = (wing: number) => (first+wing)*length
  const hallSpan = (wing: number) => ({left: originX(wing)-7, right: originX(wing)+14.1})
  const portals: Floor['portals'] = []
  const rooms: Entry[] = []
  const hallShell: Box[][] = Array.from({length:wings},()=>[])
  const shell = new Builder()
  const halls = Array.from({ length: wings }, () => new Builder())
  const stripOffsets = [-4.5,0,4.5,9,12.65]
  const end = originX(wings)-7.1
  // 廊下のAO用に近傍の躯体を集める。衝突用の床と壁は各区画が所有する。
  const maxDepth = Math.max(...designs.map(d => d.depth))
  shell.solid([originX(0)-7.2,-0.2,-0.4-maxDepth], [end+0.1,0,4+maxDepth])
  shell.solid([originX(0)-7.2,hallHeight,-0.2], [end+0.1,hallHeight+0.2,3.8])
  for (const side of [-1,1]) {
    const row = halls.flatMap((_,wing) => Array.from({length:3},(_,i) => {
      const index = (indexOf(wing)-level*2)*6 + (side < 0 ? 0 : 3) + i
      return designs[index] && linked(hallId(wing),'room-'+(level*12+index+1)) ? designs[index] : undefined
    }))
    const entry = side < 0 ? -0.2 : 3.8
    for (let i = 0; i <= row.length; i++) {
      // 共有壁は長い側・高い側まで伸ばす。各室に見せる面だけを個別に生成する。
      const x = originX(0)+(i-1)*7.1
      const depth = Math.max(row[i-1]?.depth ?? 0, row[i]?.depth ?? 0)
      const height = Math.max(row[i-1]?.height ?? 0, row[i]?.height ?? 0)
      if (!depth) continue
      shell.solid([x-0.1,0,Math.min(entry,entry+side*depth)], [x+0.1,height,Math.max(entry,entry+side*depth)])
    }
  }

  function divide(wall: Builder, a: Builder, b: Builder, normal: Normal, innerHeight = hallHeight) {
    for (const face of wall.space.faces) {
      const inner = face.normal === normal
      const limit = inner ? innerHeight : hallHeight
      // 壁の表裏と衝突用の箱は座標を共有しているので、上端だけコピーして切る。
      if (face.max[1] > limit) face.max = [face.max[0],limit,face.max[2]]
      ;(inner ? b : a).space.faces.push(face)
    }
    shell.space.blockers.push(...wall.space.blockers)
  }

  // 室の間隔には左右10cmずつの壁厚も含む。廊下側の表示面だけを内法に収め、
  // 隣の階段室や仕切りへ張り出させない。衝突・遮蔽用の箱は元の厚みを保つ。
  function fitHallWall(wall: Builder, wing: number, side: 1 | -1) {
    const {left,right} = hallSpan(wing)
    for (const face of wall.space.faces) {
      if (face.normal !== -3*side) continue
      if (face.min[0] < left) face.min = [left,face.min[1],face.min[2]]
      if (face.max[0] > right) face.max = [right,face.max[1],face.max[2]]
    }
  }

  function makeRoom(wing: number, column: number, side: 1 | -1, number: number, design: Design) {
    const x = originX(wing) + (column-0.5)*7.1
    const left = x-3.45, right = x+3.45
    const entry = side === -1 ? -0.2 : 3.8
    const { depth, height, doorHeight } = design
    const bounds = roomBounds(design)
    const z0 = bounds.min[2], z1 = bounds.max[2]
    const b = new Builder(), hall = halls[wing]
    const id = 'room-' + number
    const open = linked(hallId(wing),id)
    const key = JSON.stringify([side,open,design])
    const old = previous?.entries.get(id)
    const center = entry+side*depth/2
    const origin: Vec = [x,0,center]
    const inverse: Vec = [-x,0,-center]
    const door = new Builder()
    door.wall('z', entry-side*0.1, left-0.1, right+0.1, Math.max(height,hallHeight), [3,-3], ivory,
      open ? [{ offset: 0, width: 3.4, height: doorHeight }] : [])
    fitHallWall(door,wing,side)
    divide(door, hall, b, side < 0 ? -3 : 3, height)
    hallShell[wing].push(...door.space.colliders)
    if (open) {
      shell.solid([left,height,center+z0],[right,height+0.2,center+z1])
      hall.face([x-1.7,0,entry-Math.max(0,side*0.2)], [x+1.7,0,entry-Math.min(0,side*0.2)], 2, '#cec6b7', 'stone')
      numberPlate(hall, x, side, number, wingColors[indexOf(wing) % wingColors.length])
      portals.push({ from: hallId(wing), to: id, axis: 2, sign: side,
        min: [x-1.7,0,entry], max: [x+1.7,doorHeight,entry] })
    }
    if (old?.key === key && old.room.local) {
      rooms.push({key,room:old.room.local,primary:old.primary})
      if (old.primary && open) hall.space.lights.push(shiftLight(old.primary,origin))
      return
    }
    // 入口壁だけ廊下と面を分ける。以降の生成は階や列に依存しない床中央基準の座標。
    const inner = b.space.faces.map(f => shiftBox(f,inverse))
    b.space.faces = []
    surfaces(b,-3.45,3.45,z0,z1,height)
    b.face([-3.45,0,z0], [-3.45,height,z1], 1, ivory)
    b.face([3.45,0,z0], [3.45,height,z1], -1, ivory)
    b.space.faces.push(...inner)
    b.solid([-3.45,-0.2,z0-0.2],[3.45,0,z1+0.2],false)
    b.solid([-3.45,height,z0],[3.45,height+0.2,z1],false)
    b.solid([-3.65,0,z0],[-3.45,height,z1],false)
    b.solid([3.45,0,z0],[3.65,height,z1],false)
    if (open) b.solid([-3.45,hallHeight,-0.2-center],[3.45,hallHeight+0.2,3.8-center],false)
    b.space.blockers.push(...door.space.blockers.map(box=>shiftBox(box,inverse)))
    const structure: Box[] = [
      {min:[-3.55,-0.2,z0],max:[3.55,0,z1]},
      {min:[-3.45,height,z0],max:[3.45,height+0.2,z1]},
      {min:[-3.55,0,z0],max:[-3.45,height,z1]},
      {min:[3.45,0,z0],max:[3.55,height,z1]},
    ]
    if (!open) structure.push(...door.space.colliders.map(box=>shiftBox(box,inverse)))
    const room: Room = { id, bounds, space:b.space, shell:structure }
    buildObjects(interior(b,[6.9,height,depth],[0,0,0],side < 0 ? 1 : -1),roomTree(number,design),design)
    const primary = b.space.lights.length ? {...b.space.lights[0],span:undefined} : undefined
    rooms.push({key,room,primary})
    if (open) {
      if (primary) hall.space.lights.push(shiftLight(primary,origin))
      for (const light of hall.space.lights.slice(0,stripOffsets.length)) {
        if (Math.abs(light.position[0]-x)<4.5) b.space.lights.push(shiftLight(light,inverse))
      }
    }
  }

  for (const [wing, hall] of halls.entries()) {
    const origin = originX(wing), {left,right} = hallSpan(wing)
    const last = wing === wings-1
    const corridor: Room = { id: hallId(wing), space: hall.space,
      bounds: shiftBox(hallBounds(last),[origin,0,0]) }
    rooms.push({key:'',room:corridor})
    const {min,max} = corridor.bounds
    hallShell[wing].push({min:[left,-0.2,-0.2],max:[max[0],0,3.8]},
      {min:[min[0],hallHeight,-0.2],max:[max[0],hallHeight+0.2,3.8]})
    surfaces(hall, left, right, 0, 3.6, hallHeight)
    const stairsOpen = (up: boolean) => (up ? above : level>0) && linked(corridor.id,'stairs-'+(up ? level+1 : level))
    if (!wing) {
      if (stairsOpen(reverse)) stairEntrance(hall,left,-1,level,reverse)
      else hall.wall('x', left-0.1, 0, 3.6, hallHeight, [1], ivory)
    }
    if (last) {
      if (stairsOpen(!reverse)) stairEntrance(hall,right,1,level,!reverse)
      else hall.wall('x', right+0.1, 0, 3.6, hallHeight, [-1], ivory)
    }
    for (const dx of stripOffsets) {
      const x = origin+dx, w = dx > 12 ? 2.4 : 3.92
      hall.block([x-w/2,3.53,1.69], [x+w/2,hallHeight,1.91], iron, glow)
      hall.face([x-w/2+0.05,3.52,1.73], [x+w/2-0.05,3.52,1.87], -2, '#f4fbff', 'unlit')
      hall.space.lights.push({ kind: 'strip', position: [x,3.47,1.8], span: [w-0.22,0,0], power: [5,5.6,6] })
    }
    for (let i = 0; i < 6; i++) {
      const index = (indexOf(wing)-level*2)*6+i
      const design = designs[index]
      if (design) {
        makeRoom(wing, i%3, i < 3 ? -1 : 1, level*12+index+1, design)
      } else {
        // 空き区画は開口なしの壁で塞ぐ。追加時に同じ位置を入口に置き換える。
        const x = origin+(i%3-0.5)*7.1
        const closed = new Builder()
        closed.wall('z', i < 3 ? -0.1 : 3.7, x-3.55, x+3.55, hallHeight, [i < 3 ? 3 : -3], ivory)
        fitHallWall(closed,wing,i < 3 ? -1 : 1)
        for (const face of closed.space.faces) {
          if (!face.surface) face.flexibleDensity = true
          hall.space.faces.push(face)
        }
        hallShell[wing].push(...closed.space.colliders)
        shell.space.blockers.push(...closed.space.blockers)
      }
    }
    if (last) continue
    // 通路を交互にずらし、4区画を直線で見通せないようにする。
    const wall = new Builder(), offset = wing%2 ? -0.9 : 0.9
    const low = 1+offset, high = 2.6+offset
    const connected = linked(corridor.id,hallId(wing+1))
    wall.wall('x', right+0.1, 0, 3.6, hallHeight, [-1,1], wingColors[indexOf(wing) % wingColors.length],
      connected ? [{ offset, width: 1.6, height: 2.85 }] : [])
    divide(wall, hall, halls[wing+1], 1)
    hallShell[wing].push(...wall.space.colliders)
    if (!connected) {
      hallShell[wing+1].push(...wall.space.colliders)
      continue
    }
    hall.face([right,0,low], [right+0.2,0,high], 2, '#cec6b7', 'stone')
    portals.push({ from: corridor.id, to: hallId(wing+1), axis: 0, sign: 1,
      min: [right+0.2,0,low], max: [right+0.2,2.85,high] })
  }
  for (const [wing,hall] of halls.entries()) {
    const entry = rooms.find(e=>e.room.id===hallId(wing))!
    const {id,bounds,space} = entry.room
    const nearby = shell.space.blockers.filter(box => near(box,bounds))
    const localBoxes = nearby.map(box => [
      box.min.map((v,i) => Math.max(v,bounds.min[i]-0.7)),
      box.max.map((v,i) => Math.min(v,bounds.max[i]+0.7)),
    ])
    const key = JSON.stringify([bounds,space.faces,space.signs,space.lights,localBoxes,hallShell[wing]])
    const old = previous?.entries.get(id)
    const inverse: Vec = [-originX(wing),0,0]
    entry.key = key
    entry.room = old?.key === key && old.room.local ? old.room.local : {
      id,bounds:shiftBox(bounds,inverse),shell:hallShell[wing].map(box=>shiftBox(box,inverse)),
      space:shiftSpace({...hall.space,blockers:space.blockers.concat(nearby)},inverse),
    }
  }
  return {rooms,portals}
}
