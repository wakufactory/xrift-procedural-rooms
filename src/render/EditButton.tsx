import { useEffect, useMemo, useState } from 'react'
import { Interactable } from '@xrift/world-components'
import { CanvasTexture, SRGBColorSpace } from 'three'
import type { EditResult } from '../runtime/editing.ts'

export function Button({ id, text, y, press, prefix }: {
  id: string, prefix: string, text: string, y: number, press: () => EditResult
}) {
  const [status, setStatus] = useState<EditResult>('ok')
  useEffect(() => {
    if (status === 'ok') return
    const timer = setTimeout(() => setStatus('ok'), 1500)
    return () => clearTimeout(timer)
  }, [status])
  const caption = status === 'occupied' ? '使用中' : status === 'limit' ? '上限です' :
    status === 'invalid' ? '変更不可' : text
  const map = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 384
    canvas.height = 96
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = status !== 'ok' ? '#8c3d2b' : id === 'add' ? '#226555' : '#23343d'
    ctx.fillRect(0,0,384,96)
    ctx.fillStyle = '#fff9ec'
    ctx.font = 'bold 46px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(caption,192,50)
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    return texture
  },[caption, status, id])
  useEffect(() => () => map.dispose(),[map])
  return <Interactable id={prefix+'-'+id} interactionText={caption} onInteract={() => setStatus(press())}>
    <mesh position={[0,y,0]}>
      <planeGeometry args={[0.74,0.185]} />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  </Interactable>
}
