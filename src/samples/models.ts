import { simple } from './simple.ts'
import { gallery } from './gallery.ts'
import { residence } from './residence/layout.ts'

export const models = {
  residence,
  simple,
  flat: (seed: number) => residence(seed, 'flat'),
  standard: (seed: number) => residence(seed, 'standard'),
  gallery,
}
export type Model = keyof typeof models

export function selectModel(value: string | null): Model {
  return value && Object.prototype.hasOwnProperty.call(models, value) ? value as Model : 'residence'
}
