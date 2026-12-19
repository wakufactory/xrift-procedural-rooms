// xrift-building/src/building/compiler/walls.ts から開口の矩形分割のみ流用
export type OpeningSpec = { offset: number, width: number, bottom?: number, height: number }
type WallSegment = { start: number, end: number, bottom: number, top: number }
type WallOpening = WallSegment & { splitAxis: 'horizontal' | 'vertical' }
const EPSILON = 0.001

export function splitWallSegments(
  wallLength: number,
  floorHeight: number,
  openings: (OpeningSpec & { splitAxis?: WallOpening['splitAxis'] })[],
): WallSegment[] {
  let segments: WallSegment[] = [{ start: -wallLength / 2, end: wallLength / 2, bottom: 0, top: floorHeight }]

  for (const opening of openings) {
    const openingBottom = opening.bottom ?? 0
    segments = segments.flatMap((segment) => subtractOpening(segment, {
      start: opening.offset - opening.width / 2,
      end: opening.offset + opening.width / 2,
      bottom: openingBottom,
      top: openingBottom + opening.height,
      splitAxis: opening.splitAxis ?? 'horizontal',
    }))
  }

  return segments.filter((segment) => segment.end - segment.start > EPSILON && segment.top - segment.bottom > EPSILON)
}

function subtractOpening(segment: WallSegment, opening: WallOpening): WallSegment[] {
  const overlapStart = Math.max(segment.start, opening.start)
  const overlapEnd = Math.min(segment.end, opening.end)
  const overlapBottom = Math.max(segment.bottom, opening.bottom)
  const overlapTop = Math.min(segment.top, opening.top)
  if (overlapStart >= overlapEnd || overlapBottom >= overlapTop) return [segment]

  const pieces: WallSegment[] = []
  if (opening.splitAxis === 'vertical') {
    if (segment.bottom < overlapBottom) pieces.push({ ...segment, top: overlapBottom })
    if (overlapTop < segment.top) pieces.push({ ...segment, bottom: overlapTop })
    if (segment.start < overlapStart) pieces.push({ start: segment.start, end: overlapStart, bottom: overlapBottom, top: overlapTop })
    if (overlapEnd < segment.end) pieces.push({ start: overlapEnd, end: segment.end, bottom: overlapBottom, top: overlapTop })
    return pieces
  }
  if (segment.start < overlapStart) pieces.push({ ...segment, end: overlapStart })
  if (overlapEnd < segment.end) pieces.push({ ...segment, start: overlapEnd })
  if (segment.bottom < overlapBottom) pieces.push({ start: overlapStart, end: overlapEnd, bottom: segment.bottom, top: overlapBottom })
  if (overlapTop < segment.top) pieces.push({ start: overlapStart, end: overlapEnd, bottom: overlapTop, top: segment.top })
  return pieces
}

