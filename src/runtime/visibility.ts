import { Frustum, Matrix4, Plane, Vector3, type Camera } from 'three'
import type { Floor, Portal } from '../compile/rooms.ts'

function opening(p: Portal) {
  const axis = p.axis === 2 ? 0 : 2
  const a = new Vector3().fromArray(p.min), c = new Vector3().fromArray(p.max)
  const b = a.clone().setComponent(axis, p.max[axis])
  const d = a.clone().setY(c.y)
  return { portal: p, corners: [a, b, c, d], center: a.clone().lerp(c, 0.5) }
}

// 扉の四辺と視点で作る視錐台を次の区画へ引き継ぐ。左右眼で別々に探索する。
export function roomVisibility(floor: Floor) {
  // 屋外・室内の両方から窓をたどる。窓の多い棟でも各室では接続先だけを検査する。
  const links = new Map<string,ReturnType<typeof opening>[]>()
  for (const p of [...floor.portals,...(floor.exterior?.windows ?? [])]) {
    const link = opening(p)
    for (const id of [p.from,p.to]) {
      const list = links.get(id)
      if (list) list.push(link)
      else links.set(id,[link])
    }
  }
  const current = new Set<string>(), visible = new Set<string>(), path = new Set<string>()
  const inverse = new Matrix4(), pose = new Matrix4(), projection = new Matrix4()
  const eye = new Vector3(), frustum = new Frustum()
  const planes = Array.from({ length: 4 * (floor.rooms.length + 1) }, () => new Plane())
  const buffer = () => Array.from({ length: planes.length + 4 }, () => new Vector3())
  const first = buffer(), second = buffer()

  // 各平面で開口の多角形を切り取る。開口の四隅がすべて視野外でも中央が見える場合がある。
  function intersects(corners: Vector3[], count: number) {
    let src = first, dst = second, length = 4
    for (let i = 0; i < 4; i++) src[i].copy(corners[i])
    for (let i = 0; i < count; i++) {
      const plane = planes[i]
      let next = 0
      let a = src[length - 1], da = plane.distanceToPoint(a) + 0.003
      for (let j = 0; j < length; j++) {
        const b = src[j], db = plane.distanceToPoint(b) + 0.003
        if ((da < 0) !== (db < 0)) dst[next++].lerpVectors(a, b, da / (da - db))
        if (db >= 0) dst[next++].copy(b)
        a = b
        da = db
      }
      if (!next) return false
      const temp = src
      src = dst
      dst = temp
      length = next
    }
    return true
  }

  function visit(id: string, count: number) {
    visible.add(id)
    path.add(id)
    for (const { portal: p, corners, center } of links.get(id) ?? []) {
      const to = p.from === id ? p.to : p.from
      if (path.has(to)) continue
      const direction = p.from === id ? p.sign : -p.sign
      if ((p.min[p.axis] - eye.getComponent(p.axis)) * direction <= 0) continue
      if (!intersects(corners, count)) continue
      for (let i = 0; i < 4; i++) {
        const plane = planes[count + i].setFromCoplanarPoints(eye, corners[i], corners[(i + 1) % 4])
        if (plane.distanceToPoint(center) < 0) plane.negate()
      }
      visit(to, count + 4)
    }
    path.delete(id)
  }

  function addEye(view: Camera) {
    pose.premultiply(inverse)
    eye.setFromMatrixPosition(pose)
    projection.multiplyMatrices(view.projectionMatrix, pose.invert())
    frustum.setFromProjectionMatrix(projection)
    // 扉がnear面を横切っても部屋を消さない。遠方は通常のThree.jsカリングに任せる。
    for (let i = 0; i < 4; i++) planes[i].copy(frustum.planes[i])
    let found = false
    let indoors = false
    for (const { id, areas, bounds: { min, max } } of floor.rooms) {
      // 入口の前後12cmでは両方から探索。頭を壁の外へ出した場合は安全側に倒す。
      if (eye.x < min[0] - 0.12 || eye.x > max[0] + 0.12 ||
          eye.z < min[2] - 0.12 || eye.z > max[2] + 0.12 || eye.y < min[1] || eye.y > max[1]) continue
      if (areas && !areas.some(a=>eye.x>=a.min[0]-0.12 && eye.x<=a.max[0]+0.12 &&
          eye.z>=a.min[2]-0.12 && eye.z<=a.max[2]+0.12)) continue
      current.add(id)
      found = true
      if (areas ? areas.some(a=>eye.x>=a.min[0] && eye.x<=a.max[0] && eye.z>=a.min[2] && eye.z<=a.max[2])
        : eye.x > min[0] && eye.x < max[0] && eye.z > min[2] && eye.z < max[2]) indoors = true
      visit(id, 4)
    }
    // 敷居付近では室内側の12cmの余裕と屋外側の探索を併用する。
    if (floor.exterior && !indoors) {
      current.add(floor.exterior.id)
      visit(floor.exterior.id,4)
    } else if (!found) for (const r of floor.rooms) visible.add(r.id)
  }

  return {
    visible, current, eye,
    update(rootWorld: Matrix4, camera: Camera, eyes?: readonly Camera[]) {
      current.clear()
      visible.clear()
      inverse.copy(rootWorld).invert()
      if (eyes?.length) {
        // WebXRManagerは当フレームの眼のローカル行列を描画直前にワールド座標に変換する。
        camera.parent?.updateWorldMatrix(true, false)
        for (const view of eyes) {
          pose.copy(view.matrix)
          if (camera.parent) pose.premultiply(camera.parent.matrixWorld)
          addEye(view)
        }
      } else {
        camera.updateWorldMatrix(true, false)
        pose.copy(camera.matrixWorld)
        addEye(camera)
      }
    },
  }
}
