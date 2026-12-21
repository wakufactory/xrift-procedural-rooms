import { Builder, type Emitter } from '../compile/space.ts'
import { placeRoom, scenePositions, shiftBox, shiftLight, subtract } from '../compile/scene.ts'
import type { Floor, Room } from '../compile/rooms.ts'
import { hallHeight, interior, ivory, numberPlate, surfaces } from './residence/interior.ts'
import { buildObjects } from './residence/objects.ts'
import { sizes } from './residence/plan.ts'
import { presets } from './residence/tree.ts'
import type { SceneTree } from './residence/scene.ts'

/**
 * 長さ6.9 mの廊下と、向かい合うリビング・ダイニングを生成する固定サンプル。
 * 開発時は /?model=simple で選択する。寸法の単位は m、Y 軸は上向き。
 *
 * @returns 建物座標の境界・開口・当たり判定と、区画ごとのローカルなベイク入力を持つ Floor。
 * @see docs/simple-reference.md に各メソッドの引数、座標図、変更例を記載。
 */
export function simple(): Floor {
  // 1. 配置を定義する。廊下の内側は Z=0〜3.6、両側の壁は厚さ0.2。
  // 各室の原点は壁を通り抜けた先の入口中央の床。廊下を +X に歩くと01が左、02が右。
  // presets は照明と家具の2ノードを返す。ここで item / lamp を替えると模様替えできる。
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
  // 親からの相対位置を合算し、区画IDから建物内の原点を引けるようにする。
  // 室内の家具・照明はここでは展開せず、後で各室の buildObjects に渡す。
  const positions = scenePositions(scene)
  const floor: Floor = {scene,rooms:[],portals:[],colliders:[]}

  // 2. 廊下を作る。section の見える床は壁の内側まで。
  // 歩行と遮蔽に使う床の箱は入口の敷居まで延ばし、隣室の床との隙間をなくす。
  const hall = section(0,3.6,hallHeight)
  hall.solid([-3.45,-0.2,-0.2],[3.45,0,3.8])

  // 天井灯を下から見るために法線を -Y（-2）にする。unlit は器具自体の見た目。
  // 周囲を照らすのは、その5 cm下に置いた長さ3.6 mの線光源。span は両端の差を表す。
  hall.face([-1.8,3.55,1.72],[1.8,3.55,1.88],-2,'#fff9e9','unlit')
  const strip: Emitter = {kind:'strip', position:[0,3.5,1.8], span:[3.6,0,0], power:[6,6,6]}
  hall.space.lights.push(strip)
  // 正面の壁は X=3.45。絵を1 cm手前に出し、壁と同じ平面に重なるのを避ける。
  hall.face([3.44,0.95,1.05],[3.44,2.45,2.55],-1,'#ffffff','print')
  const origin = positions.get(hallId)!
  // spawnPose は先頭の区画を既定の出発地点に使う。hall.space はこの後も
  // 同じ参照に入口壁、番号札、各室から届く光を追加する。
  const locals: Room[] = [
    {id:hallId, bounds:{min:[-3.45,0,-0.2],max:[3.45,hallHeight,3.8]}, space:hall.space},
  ]

  // 3. このサンプルは scene 直下の2室を処理する。両室とも入口の中心は X=0。
  for (const node of scene.children) {
    if (node.kind !== 'room') continue
    const position = positions.get(node.id)!
    // entry を室内の点に足すと廊下座標になる。逆向きには下の inverse を使う。
    // side は部屋の奥へ進む Z の符号。01は -Z、02は +Z。
    const entry = subtract(position,origin)
    const side = entry[2]<0 ? -1 : 1
    const {depth,height} = sizes[node.type]
    // Box の min と max が逆転しないよう、小さい方から並べる。
    // standard の場合、01の室内は Z=-6.8〜0、02は Z=0〜6.8。
    const z0 = Math.min(0,side*depth), z1 = Math.max(0,side*depth)
    const room = section(z0,z1,height)
    room.solid([-3.45,-0.2,z0],[3.45,0,z1])

    // 4. 入口壁を廊下座標で一度だけ作る。wall の第2引数は壁の厚みの中心なので、
    // 室内側の面から廊下へ10 cm戻す。開口の上には少なくとも30 cm残す。
    const door = new Builder()
    const doorHeight = Math.min(2.85,height-0.3)
    door.wall('z',entry[2]-side*0.1,-3.45,3.45,hallHeight,[-3,3],ivory,
      [{offset:0,width:3.4,height:doorHeight}])
    // ±3 は ±Z 面。3*side に一致する面だけが室内から見える。
    // 壁の反対面と開口の左右・上の面は、廊下のメッシュとライトマップにまとめる。
    const inverse = subtract(origin,position)
    for (const face of door.space.faces) {
      if (face.normal === 3*side) room.space.faces.push(shiftBox(face,inverse))
      else hall.space.faces.push(face)
    }
    // 物理は全区画で共有するため、同じ壁の箱は廊下に1回だけ登録する。
    // 影とAOは区画ごとに独立して計算するので、両方に各座標系の遮蔽物を渡す。
    hall.space.colliders.push(...door.space.colliders)
    hall.space.blockers.push(...door.space.blockers)
    room.space.blockers.push(...door.space.blockers.map(box=>shiftBox(box,inverse)))
    // 開口の下にだけ床の表示面を足す。半幅1.7は上の開口幅3.4の半分。
    // 番号札も廊下に含めると、部屋が非表示の間も廊下から番号を読める。
    hall.face([-1.7,0,side<0 ? -0.2 : 3.6],[1.7,0,side<0 ? 0 : 3.8],2,'#cec6b7','stone')
    numberPlate(hall,0,side,Number(node.id.slice(5)),side<0 ? '#326465' : '#955036')

    // Portal はカリングと部屋指定スポーンに使う開口矩形。axis は配列の添字（2 = Z）。
    // 室内の Z=0 に定義し、入口の建物座標を加える。壁の穴・敷居と幅をそろえる。
    floor.portals.push(shiftBox({from:hallId,to:node.id,axis:2,sign:side,
      min:[-1.7,0,0],max:[1.7,doorHeight,0]},position))

    // 5. 入口を原点に家具・照明・奥壁を生成する。interior が左右の部屋の向きを吸収する。
    // daylight では奥壁に窓も作るため、section で奥壁を作ると窓が塞がる。
    buildObjects(interior(room,0,0,side,depth,height),node)

    // 開口を通る光を近似する。室内の最初の光源を廊下へ渡し、span を外して
    // 1サンプルに抑える。廊下灯を先に追加すると、無灯の室で廊下灯を二重に数えてしまう。
    const primary = room.space.lights[0]
    if (primary) hall.space.lights.push(shiftLight({...primary,span:undefined},entry))
    room.space.lights.push(shiftLight(strip,inverse))
    locals.push({id:node.id,bounds:{min:[-3.45,0,z0],max:[3.45,height,z1]},space:room.space})
  }

  // 6. 区画を配置する。stoneOrigin は床材のUVの基準で、敷居をまたいで目地をそろえる。
  // placeRoom は元の区画を local に保持し、視点判定用の bounds を建物座標に移す。
  // Rapier に渡す箱も同じ位置だけずらす。元の頂点や光源を動かすと二重移動になる。
  for (const local of locals) {
    const position = positions.get(local.id)!
    local.stoneOrigin = position
    floor.rooms.push(placeRoom(local,position))
    for (const box of local.space.colliders) floor.colliders.push(shiftBox(box,position))
  }
  return floor
}

/**
 * 廊下と各室に共通の、内幅6.9 mの床面・天井・X方向両端の壁を作る。
 * @param z0 区画ローカルの Z 最小値。
 * @param z1 区画ローカルの Z 最大値。
 * @param height 床面 Y=0 から天井下面までの高さ。
 * @returns 入口、奥壁、家具などを呼び出し側で追加するための Builder。
 */
function section(z0: number, z1: number, height: number) {
  const b = new Builder()
  // surfaces は表示面だけを追加する。天井の箱はここで、床の箱は敷居の有無に応じて
  // 呼び出し側で作る。壁の中心は X=±3.55、厚みの半分を引いた内面は X=±3.45。
  surfaces(b,-3.45,3.45,z0,z1,height)
  b.solid([-3.45,height,z0],[3.45,height+0.2,z1])
  b.wall('x',-3.55,z0,z1,height,[1],ivory)
  b.wall('x',3.55,z0,z1,height,[-1],ivory)
  return b
}
