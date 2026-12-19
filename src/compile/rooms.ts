import type { Box, Space } from './space.ts'

// 各区画は建物ローカル座標を共有。開口は2区画を結ぶ軸平行の矩形。
export type Room = { id: string, bounds: Box, space: Space }
export type Portal = Box & { from: string, to: string, axis: 0 | 2, sign: 1 | -1 }
export type Floor = { rooms: Room[], portals: Portal[], colliders: Box[] }
