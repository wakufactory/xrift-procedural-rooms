import { roomDesigns } from '../src/samples/residence/edits.ts'
import { compileResidence } from '../src/samples/residence/layout.ts'

// 編集とシーン配置のテストで同じ初期間取りを使う。
export function build(state, previous) {
  return compileResidence(roomDesigns(42,state), { previous, layout:state.layout })
}

export function changed(before, after) {
  return after.floor.rooms.filter(room => before.entries.get(room.id)?.room !== room).map(room => room.id)
}
