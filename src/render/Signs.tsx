import { Text } from '@react-three/drei'
import { FrontSide } from 'three'
import { useXRift } from '@xrift/world-components'
import type { Sign } from '../compile/space.ts'

// 全案内で同じフォントと字形アトラスを共有する。看板は壁に固定し、背面からは描かない。
export function Signs({ signs }: { signs: Sign[] }) {
  const { baseUrl } = useXRift()
  return <>{signs.map(({text,position,yaw,fontSize,color}) =>
    <Text key={text} name={'sign-'+text} position={position} rotation={[0,yaw,0]}
      font={baseUrl+'fonts/inter-latin-600-normal.woff'} characters="0123456789 ↑↓F"
      fontSize={fontSize} anchorX="center" anchorY="middle" color={color}
      material-side={FrontSide} material-toneMapped={false} material-depthWrite={false}>
      {text}
    </Text>
  )}</>
}
