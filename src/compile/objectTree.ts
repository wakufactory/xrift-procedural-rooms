import type { Vec } from './space.ts'

// 描画用の Group とは独立した、JSON で共有できる編集単位。ID はルーム内で一意。
export type ObjectNode<T> = T & {
  id: string
  position?: Vec
  children?: ObjectNode<T>[]
}
export type RoomNode<T> = { kind: 'room', id: string, children: ObjectNode<T>[] }

// 親の座標系を引き継いで深さ優先で展開する。変換は生成時にだけ必要。
export function visitObjects<T>(root: RoomNode<T>, visit: (node: ObjectNode<T>, position: Vec) => void) {
  function walk(nodes: ObjectNode<T>[], parent: Vec) {
    for (const node of nodes) {
      const p = node.position
      const origin: Vec = p ? [parent[0]+p[0],parent[1]+p[1],parent[2]+p[2]] : parent
      visit(node,origin)
      if (node.children) walk(node.children,origin)
    }
  }
  walk(root.children,[0,0,0])
}
