/**
 * 開発環境用エントリーポイント
 *
 * ローカル開発時（npm run dev）に使用されます。
 * 本番ビルド（npm run build）では使用されません（vite.config.ts で入口から外しています）。
 */

import { XRiftProvider } from '@xrift/world-components'
import { DevEnvironment } from '@xrift/world-components/dev'
import type { CameraConfig, PhysicsConfig } from '@xrift/world-components'
import { createRoot } from 'react-dom/client'
import { World } from './World'
import { devSeed } from './runtime/seed.ts'
import { floorPlanToTree } from './samples/floorplan/tree.ts'
import { selectModel } from './samples/models.ts'
import xriftConfig from '../xrift.json'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Root element not found')

const environment = xriftConfig.world as {
  physics?: PhysicsConfig
  camera?: CameraConfig
  outputBufferType?: string
}

const params = new URLSearchParams(location.search)
const bake = params.get('bake')
const culling = params.get('culling')
const draft = params.get('model') === 'floorplan' && params.has('draft')
  ? sessionStorage.getItem('floorplan-draft') : null
const seed = devSeed(params.get('seed'))
createRoot(rootElement).render(
  <XRiftProvider baseUrl="/">
    <DevEnvironment
      physicsConfig={environment.physics}
      camera={environment.camera}
      outputBufferType={environment.outputBufferType}
    >
      <World
        planTree={draft ? floorPlanToTree(JSON.parse(draft)) : undefined}
        editable={params.get('edit') === '1'}
        initialRooms={params.has('rooms') ? Number(params.get('rooms')) : undefined}
        model={selectModel(params.get('model'))}
        seed={seed}
        bakeMode={bake === 'cpu' || bake === 'gpu' ? bake : undefined}
        culling={culling === '0' || culling === '1' ? culling === '1' : undefined}
        debugRooms={params.get('debugRooms') === '1'}
        startStair={params.has('stairs') ? Number(params.get('stairs')) : undefined}
        startRoom={params.has('room') ? Number(params.get('room')) : undefined}
      />
    </DevEnvironment>
  </XRiftProvider>,
)
