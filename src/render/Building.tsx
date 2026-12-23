import { Suspense, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { DataTexture, DoubleSide, Group, LinearFilter, Mesh, MeshBasicMaterial, type Texture, type WebGLRenderer } from 'three'
import { findFaceOverlaps } from '../compile/overlaps.ts'
import type { GroupKind, SceneGroup, SceneRoot } from '../compile/scene.ts'
import type { Exterior, Floor, Placement, Room } from '../compile/rooms.ts'
import { roomVisibility } from '../runtime/visibility.ts'
import { nextBake } from '../runtime/schedule.ts'
import { range, unwrap } from '../lighting/atlas.ts'
import { bake } from '../lighting/bake.ts'
import { gpuBake } from '../lighting/gpu.ts'
import { print, stone } from './finishes.ts'
import { geometry } from './geometry.ts'
import { Signs } from './Signs.tsx'
import { roomCache } from './roomCache.ts'

export type BakeMode = 'gpu' | 'cpu'

// 反射・屈折用の追加レンダーは不要。両面のうち手前から見える1面分だけ合成する。
function glassMaterial() {
  const material = new MeshBasicMaterial({
    vertexColors:true, toneMapped:false, transparent:true, opacity:0.12,
    depthWrite:false, side:DoubleSide,
  })
  material.forceSinglePass=true
  return material
}

function prepareRoom(room: Room, mode: BakeMode, textures: { stone: Texture, print: Texture }) {
  const { space } = room
  const root = new Group()
  root.name = room.id
  const atlas = unwrap(space.faces)
  const { size, charts } = atlas
  const byFace = new Map(charts.map(c => [c.face, c]))
  // GPUベイク中だけ使う均一な照明。未完成の領域を表示しない。
  const placeholder = new DataTexture(new Uint8Array([41, 41, 41, 255]), 1, 1)
  placeholder.channel = 1
  placeholder.needsUpdate = true
  const batches = Array.from(new Set(space.faces.map(f => f.finish)), finish => {
    const material = finish==='glass' ? glassMaterial() : new MeshBasicMaterial({
      vertexColors: true,
      map: finish === 'stone' || finish === 'print' ? textures[finish] : null,
      lightMap: finish === 'unlit' ? null : placeholder,
      lightMapIntensity: Math.PI * range,
      toneMapped: false,
    })
    const faces = space.faces.filter(f => f.finish === finish)
    const mesh = new Mesh(geometry(faces, byFace, size, room.stoneOrigin), material)
    root.add(mesh)
    return mesh
  })
  function display(texture: Texture) {
    for (const { material } of batches) {
      if (material.lightMap) material.lightMap = texture
    }
  }

  function cpuBake() {
    const pixels = new Uint8Array(size * size * 4)
    const map = new DataTexture(pixels, size, size)
    map.channel = 1
    map.minFilter = map.magFilter = LinearFilter
    const task = bake(space, atlas, pixels)
    return {
      advance(budget: number) {
        const deadline = performance.now() + budget
        do {
          const result = task.next()
          if (result.done) return true
          if (result.value) {
            map.needsUpdate = true
            display(map)
            break
          }
        } while (performance.now() < deadline)
        return false
      },
      dispose() { map.dispose() },
    }
  }

  let gpu: ReturnType<typeof gpuBake> | undefined
  let cpu: ReturnType<typeof cpuBake> | undefined
  let done = false
  let start = 0
  return {
    room, root, bounds:room.bounds,
    advance(renderer: WebGLRenderer) {
      if (done) return true
      if (!start) start = performance.now()
      if (mode === 'gpu' && !cpu) {
        try {
          gpu ??= gpuBake(renderer, space, atlas)
          if (!gpu.advance()) return false
          display(gpu.target.texture)
          done = true
        } catch (error) {
          console.warn('[Light Studies] GPU bake failed, switching to CPU', error)
          gpu?.dispose()
          gpu = undefined
        }
      }
      if (!done) {
        cpu ??= cpuBake()
        done = cpu.advance(renderer.xr.isPresenting ? 0.65 : 3)
      }
      if (done) console.info('[Light Studies] bake ready', room.id, size, gpu ? 'GPU' : 'CPU', Math.round(performance.now() - start), 'ms')
      return done
    },
    dispose() {
      gpu?.dispose()
      cpu?.dispose()
      placeholder.dispose()
      for (const batch of batches) {
        batch.geometry.dispose()
        batch.material.dispose()
      }
    },
  }
}

// 屋外は頂点色と既存の石材テクスチャだけで描画し、大きな地面をベイク対象にしない。
function prepareExterior(root: Group, exterior: Exterior, stone: Texture) {
  const group = new Group()
  group.name = exterior.id
  const batches = Array.from(new Set(exterior.space.faces.map(f=>f.finish)),finish => {
    const faces = exterior.space.faces.filter(f=>f.finish===finish)
    const material = finish==='glass' ? glassMaterial() : new MeshBasicMaterial({
      vertexColors:true, toneMapped:false, map:finish==='stone' ? stone : null,
    })
    const mesh = new Mesh(geometry(faces,new Map(),1),material)
    mesh.name='exterior-'+finish
    group.add(mesh)
    return mesh
  })
  // 不透明窓の内面だけを1メッシュにまとめ、屋外の可視判定と切り離す。
  if (exterior.insidePanes.length) {
    const panes = new Mesh(geometry(exterior.insidePanes,new Map(),1),
      new MeshBasicMaterial({vertexColors:true,toneMapped:false}))
    panes.name='inside-panes'
    root.add(panes)
    batches.push(panes)
  }
  root.add(group)
  return { exterior, group, dispose() {
    root.remove(group)
    for (const mesh of batches) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  } }
}

function prepare(root: Group, mode: BakeMode) {
  const textures = { stone: stone(), print: print() }
  const cache = roomCache(room => prepareRoom(room, mode, textures))
  type Item = ReturnType<typeof prepareRoom>
  let rooms: Item[] = [], pending: Item[] = []
  let outside: ReturnType<typeof prepareExterior> | undefined
  return {
    get outside() { return outside?.group },
    get rooms() { return rooms },
    get pending() { return pending },
    sync(floor: Floor, debug: boolean) {
      if (outside?.exterior !== floor.exterior) {
        outside?.dispose()
        outside = floor.exterior && prepareExterior(root,floor.exterior,textures.stone)
      }
      const diff = cache.sync(floor.rooms)
      rooms = diff.rooms
      // 距離によるベイク順だけは視点と同じ建物座標で評価する。
      rooms.forEach((item,i) => { item.bounds = floor.rooms[i].bounds })
      pending = pending.filter(item => !diff.removed.includes(item)).concat(diff.added)
      root.userData.logged = false
      if (debug) console.info('[Light Studies] prepare', diff.added.map(item => item.room.id).join(', '))
    },
    dispose() {
      outside?.dispose()
      cache.dispose()
      textures.stone.dispose()
      textures.print.dispose()
    },
  }
}

type Props = { floor: Floor, mode: BakeMode, culling: boolean, debug: boolean }

export function Building({ floor, mode, culling, debug }: Props) {
  const gl = useThree(state => state.gl)
  const [generation, restart] = useReducer(n => n + 1, 0)
  const root = useMemo(() => new Group(), [])
  const view = useMemo(() => roomVisibility(floor), [floor])
  const [items,setItems] = useState<ReturnType<typeof prepareRoom>[]>([])
  const model = useRef<ReturnType<typeof prepare> | null>(null)
  useLayoutEffect(() => {
    const active = prepare(root, mode)
    model.current = active
    gl.domElement.addEventListener('webglcontextrestored', restart)
    return () => {
      gl.domElement.removeEventListener('webglcontextrestored', restart)
      active.dispose()
      model.current = null
    }
  }, [gl, mode, generation, root])
  useLayoutEffect(() => {
    if (import.meta.env.DEV) {
      const overlaps = findFaceOverlaps(floor)
      if (overlaps.length) console.warn('[Light Studies] overlapping faces', overlaps)
      else if (debug) console.info('[Light Studies] face check OK')
    }
    if (model.current) {
      model.current.sync(floor, debug)
      setItems(model.current.rooms)
    }
  }, [floor, debug, gl, mode, generation])
  useFrame(({ camera }) => {
    if (!model.current) return
    const { rooms, pending, outside } = model.current
    root.updateWorldMatrix(true, false)
    view.update(root.matrixWorld, camera, gl.xr.isPresenting ? gl.xr.getCamera().cameras : undefined)
    let changed = false
    if (outside) {
      const show = !culling || view.visible.has(outside.name)
      changed = outside.visible !== show
      outside.visible = show
    }
    for (const item of rooms) {
      const show = !culling || view.visible.has(item.room.id)
      if (item.root.visible !== show) {
        item.root.visible = show
        changed = true
      }
    }
    if (debug && (changed || !root.userData.logged)) {
      root.userData.logged = true
      const ids = rooms.filter(r => r.root.visible).map(r => r.room.id)
      if (outside?.visible) ids.push(outside.name)
      console.info('[Light Studies] visible', ids.join(', '))
    }
    if (pending.length) {
      const next = nextBake(pending, view.current, view.visible, view.eye)
      if (next?.advance(gl)) pending.splice(pending.indexOf(next), 1)
    }
  })
  // 配置階層は実際の Three.Group に対応する。室内のオブジェクトは従来通り結合。
  const byId = new Map(items.map(item => [item.room.id,item]))
  function renderNode(node: SceneRoot<Placement,GroupKind> | SceneGroup<Placement,GroupKind> | Placement): ReactNode {
    if (node.kind === 'scene' || node.kind === 'group' || node.kind === 'building' || node.kind === 'floor') {
      return <group key={node.id} name={node.id} position={node.position} rotation-y={node.kind==='building' ? (node.rotation ?? 0)*Math.PI/180 : 0}>
        {node.children.map(renderNode)}
      </group>
    }
    const item = byId.get(node.id)
    if (!item) return null
    const {signs} = item.room.space
    return <primitive key={node.id} object={item.root} position={node.position} dispose={null}>
      {signs.length > 0 && <Suspense fallback={null}><Signs signs={signs} /></Suspense>}
    </primitive>
  }
  return <primitive object={root} dispose={null}>
    {floor.scene ? renderNode(floor.scene) : items.map(({room}) =>
      renderNode({kind:'room',id:room.id,position:[0,0,0]}))}
  </primitive>
}
