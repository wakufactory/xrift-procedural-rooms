import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compileResidence } from '../src/samples/residence/layout.ts'
import { initialState, roomDesigns } from '../src/samples/residence/edits.ts'
import { models } from '../src/samples/models.ts'

test('door labels face the corridor and sit in front of their own plates on both sides', () => {
  for (const model of [models.residence,models.flat,models.standard,models.boxes]) {
    const floor = model(42)
    const numbers = floor.rooms.flatMap(r=>r.space.signs).filter(s=>/^\d\d$/.test(s.text))
    assert.equal(numbers.length,24)
    for (const p of floor.portals.filter(p=>p.axis===2)) {
      const hall = floor.rooms.find(r=>r.id===p.from)
      const label = hall.space.signs.find(s=>s.text===p.to.slice(5).padStart(2,'0'))
      const [x,y,z] = label.position
      assert.equal(Math.cos(label.yaw),-p.sign)
      assert.equal(y,p.min[1]+1.58)
      const plate = hall.space.faces.find(f=>f.finish==='unlit' && f.normal===-p.sign*3 &&
        x>f.min[0] && x<f.max[0] && y>f.min[1] && y<f.max[1])
      assert.ok(Math.abs((plate.min[2]-z)*p.sign-0.005)<1e-6)
    }
  }
})

test('adding floors updates the labels at each stair entrance without duplicate signs', () => {
  const designs = roomDesigns(42,initialState(48))
  let previous
  for (const count of [1,12,13,24,25,36,37,48]) {
    previous = compileResidence(designs.slice(0,count),true,previous)
    const {floor,entries} = previous
    const signs = floor.rooms.flatMap(r=>r.space.signs)
    assert.equal(signs.length,count+2*Math.floor((count-1)/12))
    for (const p of floor.portals.filter(p=>p.from.startsWith('stairs-') || p.to.startsWith('stairs-'))) {
      const up = p.to.startsWith('stairs-')
      const stair = Number((up?p.to:p.from).split('-')[1])
      const room = entries.get(up?p.from:p.to).room
      const label = room.space.signs.find(s=>s.text===(up?'↑ '+(stair+1):'↓ '+stair)+'F')
      const side = up?p.sign:-p.sign
      assert.equal(Math.sin(label.yaw),-side)
      assert.equal(label.position[1],p.min[1]+1.6)
      assert.ok(Math.abs((p.min[0]-label.position[0])*side-0.009)<1e-6)
    }
  }
})
