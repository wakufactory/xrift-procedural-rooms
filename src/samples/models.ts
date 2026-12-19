import { gallery } from './gallery.ts'
import { residence } from './residence/layout.ts'

export const models = {
  residence,
  standard: (seed: number) => residence(seed, 'standard'),
  boxes: (seed: number) => residence(seed, 'boxes'),
  gallery,
}
export function selectModel(value: string | null) {
  return value === 'gallery' || value === 'boxes' || value === 'standard' ? value : 'residence'
}
export type Model = keyof typeof models
