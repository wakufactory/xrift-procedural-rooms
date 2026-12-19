import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'

function canvas(size: number) {
  const el = document.createElement('canvas')
  el.width = el.height = size
  const ctx = el.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D unavailable')
  const texture = new CanvasTexture(el)
  texture.colorSpace = SRGBColorSpace
  return { ctx, texture }
}

// 2m角に4枚の石材。目地と小さな斑点は照明より細かいスケールで繰り返す。
export function stone() {
  const { ctx, texture } = canvas(512)
  let seed = 1234
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296
  ctx.fillStyle = '#aea99f'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = ['#fafafa', '#f3f3f3', '#f6f6f6', '#f9f8f7'][i]
    ctx.fillRect((i % 2) * 256 + 0.5, Math.floor(i / 2) * 256 + 0.5, 255, 255)
  }
  for (let i = 0; i < 40000; i++) {
    ctx.fillStyle = i % 2 ? '#55473a22' : '#fffcf744'
    ctx.fillRect(random() * 512, random() * 512, random() * 2, random() * 2)
  }
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.anisotropy = 2
  return texture
}

export function print() {
  const { ctx, texture } = canvas(512)
  ctx.fillStyle = '#f4e8cf'
  ctx.fillRect(0, 0, 512, 512)
  ctx.beginPath()
  ctx.rect(34, 34, 444, 444)
  ctx.clip()
  ctx.fillStyle = '#e3cab0'
  ctx.fillRect(0, 0, 512, 512)
  ctx.fillStyle = '#c5532d'
  ctx.beginPath()
  ctx.arc(322, 162, 87, 0, 2 * Math.PI)
  ctx.fill()
  ctx.fillStyle = '#234a47'
  ctx.beginPath()
  ctx.arc(141, 308, 154, Math.PI, 2 * Math.PI)
  ctx.lineTo(295, 512)
  ctx.lineTo(-13, 512)
  ctx.fill()
  ctx.strokeStyle = '#fcdfae'
  ctx.lineWidth = 3
  for (let r = 40; r < 224; r += 12) {
    ctx.beginPath()
    ctx.arc(424, 417, r, Math.PI, 2 * Math.PI)
    ctx.lineTo(424 + r, 512)
    ctx.moveTo(424 - r, 417)
    ctx.lineTo(424 - r, 512)
    ctx.stroke()
  }
  return texture
}
