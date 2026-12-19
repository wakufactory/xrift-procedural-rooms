// XRift は /instance/:instanceId の ID が変わるとワールドを再マウントする。
// ID全体を32ビットに畳み込み、各端末で入室直後から同じ間取りを生成する。
export function instanceSeed(pathname: string): number {
  const id = /^\/instance\/([^/]+)\/?$/.exec(pathname)?.[1]
  if (!id) return 0 // インスタンス外の配布版プレビュー

  // FNV-1a。XRiftのIDはASCIIのUUID。
  let hash = 0x811c9dc5
  for (let i = 0; i < id.length; i++) {
    hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193)
  }
  return hash >>> 0
}

export function devSeed(value: string | null): number {
  if (value && Number.isInteger(Number(value))) return Number(value) >>> 0
  return Math.floor(Math.random() * 0x100000000)
}
