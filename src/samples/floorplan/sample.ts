import world from './world.json' with {type:'json'}
import house from './house.json' with {type:'json'}
import lower from './plan.json' with {type:'json'}
import upper from './upper.json' with {type:'json'}
import { floorPlanToTree } from './tree.ts'
import { worldToTree } from './world.ts'

// ブラウザー・Node・配布ビルドで共通のファイル名。配布時も外部リクエストは不要。
export const files = {'house.json':house,'plan.json':lower,'upper.json':upper}
export function readPlan(data: unknown = world) {
  return data && typeof data==='object' && 'buildings' in data ? worldToTree(data,files) : floorPlanToTree(data)
}
