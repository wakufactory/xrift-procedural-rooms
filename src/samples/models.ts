import { worldConfig } from '../config.ts'
import { compileLivePlan, initialPlanState } from './live-floorplan/plan.ts'
import { readPlan } from './floorplan/sample.ts'
import { compilePlanTree } from './floorplan/compile.ts'
import { residence } from './residence/layout.ts'

export const models = {
  residence,
  'live-floorplan': () => compileLivePlan(initialPlanState()).floor,
  floorplan: () => compilePlanTree(readPlan()),
}
export type Model = keyof typeof models

export function selectModel(value: string | null): Model {
  return value && Object.prototype.hasOwnProperty.call(models,value) ? value as Model : worldConfig.model
}
