import { worldConfig } from '../config.ts'
import plan from './floorplan/plan.json' with { type: 'json' }
import { floorPlanToTree } from './floorplan/tree.ts'
import { compilePlanTree } from './floorplan/compile.ts'
import { simple } from './simple.ts'
import { gallery } from './gallery.ts'
import { residence } from './residence/layout.ts'

export const models = {
  residence,
  simple,
  floorplan: () => compilePlanTree(floorPlanToTree(plan)),
  flat: (seed: number) => residence(seed, 'flat'),
  standard: (seed: number) => residence(seed, 'standard'),
  gallery,
}
export type Model = keyof typeof models

export function selectModel(value: string | null): Model {
  return value && Object.prototype.hasOwnProperty.call(models, value) ? value as Model : worldConfig.model
}
