import {
  BufferGeometry, Camera, Float32BufferAttribute, LinearFilter, Mesh,
  NoBlending, Scene, ShaderMaterial, Vector3, WebGLRenderTarget, type WebGLRenderer,
} from 'three'
import type { Space } from '../compile/space.ts'
import { padding, range, type Atlas } from './atlas.ts'
import { hemisphere, jitter, samples } from './bake.ts'
import { fragmentShader, vertexShader } from './gpuShader.ts'

function atlasGeometry({ charts, size }: Atlas) {
  const positions: number[] = [], normals: number[] = [], origins: number[] = []
  const rects: number[] = [], texels: number[] = [], indices: number[] = []
  const shapes: number[] = [], edges: number[] = []
  for (const { x, y, w, h, face: { min, max, surface }, u, v, n, sign } of charts) {
    const origin = [...min], normal = [0, 0, 0]
    origin[n] = (sign > 0 ? max[n] : min[n]) + sign * 0.002
    normal[n] = sign
    let shape = [0,0,0,0], edge = [0,0,0]
    if (surface) {
      switch (surface.kind) {
        case 'sphere':
          origin.splice(0,3,...surface.center)
          shape = [...surface.radii,1]
          break
        case 'cylinder':
          origin.splice(0,3,...surface.base)
          shape = [surface.bottom,surface.height,surface.top,2]
          break
        default:
          origin.splice(0,3,...surface.origin)
          shape = [...surface.a,surface.kind === 'disc' ? 3 : 4]
          edge = surface.b
      }
    }
    const index = positions.length / 3
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const px = x + (a ? w + padding : -padding)
      const py = y + (b ? h + padding : -padding)
      positions.push(2 * px / size - 1, 2 * py / size - 1, 0)
      shapes.push(...shape)
      edges.push(...edge)
      origins.push(...origin)
      normals.push(...normal)
      rects.push(x, y, w, h)
      texels.push((max[u] - min[u]) / w, (max[v] - min[v]) / h)
    }
    indices.push(index, index + 1, index + 2, index, index + 2, index + 3)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  g.setAttribute('origin', new Float32BufferAttribute(origins, 3))
  g.setAttribute('rect', new Float32BufferAttribute(rects, 4))
  g.setAttribute('texel', new Float32BufferAttribute(texels, 2))
  g.setAttribute('shape', new Float32BufferAttribute(shapes, 4))
  g.setAttribute('edge', new Float32BufferAttribute(edges, 3))
  g.setIndex(indices)
  return g
}

// WebGL 2のuniform制限を超える場合は呼び出し側がCPUに切り替える。
export function gpuBake(renderer: WebGLRenderer, space: Space, atlas: Atlas) {
  const { size } = atlas
  const gl = renderer.getContext() as WebGL2RenderingContext
  const boxes = space.blockers
  const lights = space.lights.flatMap(samples)
  const boxCapacity = Math.max(1, boxes.length)
  const lightCapacity = Math.max(1, lights.length)
  if (!renderer.capabilities.isWebGL2 || 2 * boxCapacity + 3 * lightCapacity + 24 > renderer.capabilities.maxFragmentUniforms) {
    throw new Error('Insufficient WebGL 2 fragment uniforms')
  }
  const sun = new Vector3()
  if (space.sun) sun.fromArray(space.sun.direction).setLength(1000)
  const data = (values: number[][], width = 3) =>
    ({ value: values.length ? new Float32Array(values.flat()) : new Float32Array(width) })
  // vec4の余ったwに球の識別子、または円柱の上下半径を格納。uniform本数は変わらない。
  const rounded = boxes.some(b => b.shape)
  const material = new ShaderMaterial({
    vertexShader, fragmentShader, blending: NoBlending, depthTest: false, depthWrite: false, toneMapped: false,
    defines: { ROUND_BLOCKERS: rounded ? 1 : 0, BOX_CAPACITY: boxCapacity, LIGHT_CAPACITY: lightCapacity, LIGHT_RANGE: range.toFixed(1) },
    uniforms: {
      boxCount: { value: boxes.length }, lightCount: { value: lights.length },
      boxMin: data(boxes.map(b => [...b.min, b.shape === 'sphere' ? -1 : b.shape?.bottom ?? 0]), 4),
      boxMax: data(boxes.map(b => [...b.max, b.shape === 'sphere' ? -1 : b.shape?.top ?? 0]), 4),
      lampPosition: data(lights.map(l => [...l.position, Number(l.down)]), 4),
      lampAxis: data(lights.map(l => l.direction ? [...l.direction, l.cut] : [0, 0, 0, -2]), 4),
      lampPower: data(lights.map(l => l.power)),
      sun: { value: sun }, sunlight: { value: space.sun?.power ?? [0, 0, 0] },
      rays: data(hemisphere({ u: 0, v: 1, n: 2, sign: 1 })), offsets: { value: jitter },
    },
  })
  const target = new WebGLRenderTarget(size, size, {
    minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, generateMipmaps: false,
  })
  target.texture.channel = 1
  target.scissorTest = true
  const scene = new Scene()
  const camera = new Camera()
  const mesh = new Mesh(atlasGeometry(atlas), material)
  mesh.frustumCulled = false
  scene.add(mesh)
  let y = 0
  let fence: WebGLSync | null = null
  let finished = false

  function renderStrip(rows: number) {
    const previous = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel()
    const xr = renderer.xr.enabled, clear = renderer.autoClear
    const { checkShaderErrors, onShaderError } = renderer.debug
    let error = ''
    try {
      renderer.xr.enabled = false
      renderer.autoClear = false
      target.scissor.set(0, y, size, rows)
      renderer.setRenderTarget(target)
      if (y === 0) {
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          throw new Error('Incomplete lightmap framebuffer')
        }
        renderer.debug.checkShaderErrors = true
        renderer.debug.onShaderError = (ctx, program, vs, fs) => {
          error = ctx.getProgramInfoLog(program) || ctx.getShaderInfoLog(fs) || ctx.getShaderInfoLog(vs) || 'Shader link failed'
        }
      }
      renderer.render(scene, camera)
      if (error) throw new Error(error)
    } finally {
      renderer.debug.checkShaderErrors = checkShaderErrors
      renderer.debug.onShaderError = onShaderError
      renderer.xr.enabled = xr
      renderer.autoClear = clear
      renderer.setRenderTarget(previous, face, mip)
    }
  }

  return {
    target,
    // 毎フレーム帯状に処理。完了判定ではCPUを待機させない。
    advance(rows = renderer.xr.isPresenting ? 16 : 64) {
      if (finished) return true
      if (gl.isContextLost()) return false
      if (y < size) {
        const height = Math.min(rows, size - y)
        renderStrip(height)
        y += height
        if (y === size) fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
        return false
      }
      if (fence) {
        const result = gl.clientWaitSync(fence, 0, 0)
        if (result === gl.TIMEOUT_EXPIRED) return false
        if (result === gl.WAIT_FAILED) throw new Error('GPU bake sync failed')
        gl.deleteSync(fence)
        fence = null
      }
      finished = true
      material.dispose()
      mesh.geometry.dispose()
      return true
    },
    dispose() {
      if (fence) gl.deleteSync(fence)
      if (!finished) {
        material.dispose()
        mesh.geometry.dispose()
      }
      target.dispose()
    },
  }
}
