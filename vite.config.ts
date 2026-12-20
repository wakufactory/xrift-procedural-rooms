import react from '@vitejs/plugin-react'
import path from 'path'
import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'
import federation from '@originjs/vite-plugin-federation'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { xriftDev } from '@xrift/sdk/vite'

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    // npm run dev:vr（--mode https）のときだけ HTTPS にする。ヘッドセットから LAN 越しに開くと WebXR は HTTPS が要る
    mode === 'https' ? basicSsl() : null,
    // <Item itemId> をローカルでも本番と同じバンドルで動かすための中継（要 xrift login）
    xriftDev(),
    dts({
      entryRoot: 'src',
      exclude: ['src/dev.tsx'],
    }),
    federation({
      name: 'xrift_procedural_world',
      filename: 'remoteEntry.js',
      exposes: {
        './World': './src/index.tsx',
      },
      // 本番はXRiftホストの共有モジュールを使い、代替バンドルを配布しない。
      shared: Object.fromEntries([
        'react', 'react/jsx-runtime', 'react-dom', 'react-dom/client',
        'three', '@react-three/fiber', '@react-three/drei', '@react-three/rapier', '@xrift/world-components',
      ].map(name => [name, { import: false, generate: false, requiredVersion: '*' }])),
    }),
    {
      name: 'world-bundle',
      apply: 'build',
      enforce: 'post',
      generateBundle(_, bundle) {
        // Federationの共有モジュールからだけ参照されるRapier等の分割ファイルを除外。
        const keep = new Set(['remoteEntry.js', ...Object.keys(bundle).filter(f => f.startsWith('__federation_expose_'))])
        for (const file of keep) {
          const chunk = bundle[file]
          if (chunk?.type === 'chunk') {
            for (const dep of [...chunk.imports, ...chunk.dynamicImports, ...chunk.referencedFiles]) keep.add(dep)
          }
        }
        for (const file of Object.keys(bundle)) {
          if (file.endsWith('.js') && !keep.has(file)) delete bundle[file]
        }
      },
    },
  ],
  build: {
    target: 'esnext',
    minify: false,
    cssCodeSplit: false,
    assetsDir: '',
    rollupOptions: {
      // 本番で配信するのは remoteEntry.js（World）だけ。開発用の index.html（dev.tsx）は組み立てない。
      // 組み立てると DevEnvironment の VR エミュレーターなどが dist に出力され、
      // xrift upload のセキュリティチェックで弾かれる
      input: [],
    },
  },
  resolve: {
    alias: {
      '~': path.resolve(__dirname, './src'),
    },
  },
  define: {
    global: 'globalThis',
  },
}))
