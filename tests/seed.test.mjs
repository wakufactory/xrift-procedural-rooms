import { test } from 'node:test'
import assert from 'node:assert/strict'
import { instanceSeed, devSeed } from '../src/runtime/seed.ts'
import { plan } from '../src/samples/residence/plan.ts'

test('XRift uses the whole instance ID and generates the same plan on re-entry', () => {
  const path = '/instance/12345678-1234-4567-89ab-123456789abc'
  const seed = instanceSeed(path)
  assert.equal(seed, 2714731016)
  const other = instanceSeed(path.slice(0,-1)+'d')
  assert.notEqual(other,seed)
  assert.notDeepEqual(plan(other),plan(seed))
  assert.deepEqual(plan(instanceSeed(path+'/')),plan(seed))
  assert.deepEqual(plan(devSeed(String(seed))),plan(seed))
})

test('a standalone distribution preview uses a stable fallback', () => {
  assert.equal(instanceSeed('/tests/preview.html'),0)
  assert.equal(instanceSeed('/instance/'),0)
})

test('development draws a new seed at startup unless an integer was specified', t => {
  const random = t.mock.method(Math, 'random', () => 0.25)
  assert.equal(devSeed(null),0x40000000)
  random.mock.mockImplementation(() => 0.75)
  assert.equal(devSeed(null),0xc0000000)
  assert.equal(devSeed('invalid'),0xc0000000)
  assert.equal(devSeed('0'),0)
  assert.equal(devSeed('42'),42)
  assert.equal(devSeed('-1'),0xffffffff)
  assert.equal(random.mock.callCount(),3)
})
