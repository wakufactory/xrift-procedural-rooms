import { test } from 'node:test'
import assert from 'node:assert/strict'
import { models } from '../src/samples/models.ts'
import { unwrap } from '../src/lighting/atlas.ts'
import { gpuBake } from '../src/lighting/gpu.ts'

const floor = models.floorplan()
const space = floor.rooms[0].space
const atlas = unwrap(space.faces)
const { size } = atlas

// GPUの画素比較は /tests/bake.html。ここではXRホストへの状態復元と分割処理を検証する。
function host() {
  const initial = {}
  const restored = () => {}
  const gl = {
    isContextLost: () => false,
    checkFramebufferStatus: () => 1, FRAMEBUFFER_COMPLETE: 1,
    fenceSync: () => ({}), clientWaitSync: () => 2, TIMEOUT_EXPIRED: 2,
    deleteSync: () => {},
  }
  const renderer = {
    capabilities: { isWebGL2: true, maxFragmentUniforms: 224 },
    xr: { enabled: true, isPresenting: true },
    autoClear: true,
    debug: { checkShaderErrors: false, onShaderError: restored },
    target: initial,
    getContext: () => gl,
    getRenderTarget() { return this.target },
    getActiveCubeFace: () => 2,
    getActiveMipmapLevel: () => 3,
    setRenderTarget(target, face, mip) {
      if (target === initial) assert.deepEqual([face, mip], [2, 3])
      this.target = target
    },
    render() {},
  }
  function check() {
    assert.equal(renderer.target, initial)
    assert.equal(renderer.xr.enabled, true)
    assert.equal(renderer.autoClear, true)
    assert.deepEqual(renderer.debug, { checkShaderErrors: false, onShaderError: restored })
  }
  return { gl, renderer, check }
}

test('GPU strips cover the atlas, restore XR and wait for a signalled fence', () => {
  const { renderer, gl, check } = host()
  const task = gpuBake(renderer, space, atlas)
  let cursor = 0
  renderer.render = () => {
    assert.equal(renderer.target, task.target)
    assert.equal(renderer.xr.enabled, false)
    assert.equal(renderer.autoClear, false)
    assert.deepEqual(renderer.target.scissor.toArray(), [0, cursor, size, 16])
    cursor += 16
  }
  for (let i = 0; i < size / 16; i++) {
    assert.equal(task.advance(), false)
    check()
  }
  assert.equal(cursor, size)
  assert.equal(task.advance(), false)
  gl.clientWaitSync = () => 3
  assert.equal(task.advance(), true)
  task.dispose()
})

test('failed GPU render restores the XR host before falling back', () => {
  const { renderer, check } = host()
  const task = gpuBake(renderer, space, atlas)
  renderer.render = () => { throw new Error('render failed') }
  assert.throws(() => task.advance(), /render failed/)
  check()
  task.dispose()
})

test('a scene exceeding the uniform budget is rejected before rendering', () => {
  const { renderer, check } = host()
  renderer.capabilities.maxFragmentUniforms = 32
  assert.throws(() => gpuBake(renderer, space, atlas), /uniforms/)
  check()
})

test('all rooms have separate lightmaps within the mobile uniform budget', () => {
  const {renderer} = host()
  const jobs = floor.rooms.map(({space}) => gpuBake(renderer, space, unwrap(space.faces)))
  assert.equal(new Set(jobs.map(j => j.target.texture)).size, floor.rooms.length)
  assert.deepEqual(jobs.map(j => j.target.width), floor.rooms.map(r=>unwrap(r.space.faces).size))
  for (const j of jobs) j.dispose()
})
