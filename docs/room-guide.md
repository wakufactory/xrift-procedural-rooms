# 部屋を作るガイド

**JSONで間取りを作る場合は [フロアプランJSON制作ガイド](floorplan.md) へ。** `floorplan`、`simple`、`residence` はどれも床中央を原点にする。

このガイドでは、既存の24室に家具や照明を加える方法と、廊下から入れる独立した展示室を作る方法を扱う。コード例は制作時に追加するサンプルで、配布版のモデル一覧には含まれていない。処理の仕組みは[内部処理ドキュメント](internals.md)を参照。

短いサンプルから読む場合は [simple.ts](../src/samples/simple.ts) を開く。`simple()` の先頭にある `scene.children` に、長さ6.9 mの廊下と対面する2室を定義している。各室の `presets()` にある `item`、`lamp`、`fabric` で調度・照明・布の色を変更できる。

[廊下の端](http://localhost:5183/?model=simple)から歩くか、[01号室のリビング](http://localhost:5183/?model=simple&room=1)と[02号室のダイニング](http://localhost:5183/?model=simple&room=2)の入口を指定して開ける。配布版では `<World model="simple" />` を使う。部屋数と配置は固定で、シードや増築用の設定は使わない。

| やりたいこと | 手順 |
|---|---|
| 2室のサンプルで使うクラス・型・関数を調べる | [simple.ts リファレンス](simple-reference.md) |
| 歩行中に増築・模様替えする | [編集モードとAPI](#live) |
| 階や部屋をまとめて移動する | [シーンツリーの編集](#scene) |
| 部屋の中に親子関係を作る | [オブジェクトツリーの編集](#tree) |
| 既存の部屋に小物や家具を置く | [1. 部屋を固定する](#start) → [2. 家具を置く](#furniture) |
| 照明を変える、窓を作る | [3. 照明と窓](#lighting) |
| ランダム候補や寸法を増やす | [4. 抽選に追加する](#random) |
| 壁・入口・床から自分で作る | [5. 独立した展示室](#atelier) |
| 歩行、影、VR負荷を確認する | [6. 検証とトラブル対応](#check) |

<a id="start"></a>
## 1. 部屋を固定する

`xrift-procedural-world` 直下で作業する。Node.js 22.18以上を推奨。初回は `npm ci` を実行する。すでにサーバーが動いていれば、そのURLを使う。

```sh
npm run dev -- --port 5183
```

[平面図](http://localhost:5183/tests/plan.html?seed=42)で配置を調べ、下表の「可変寸法」から03を開く。PCでは画面をクリックしてWASDで移動、マウスで視点を変え、Escで解除する。LAN内の別端末では `localhost` を開発機のIPアドレスに置き換える。

| 比較する部屋 | URL | 見どころ |
|---|---|---|
| 03 吹き抜け | [可変寸法](http://localhost:5183/?model=residence&seed=42&room=3) | 展示台、版画、段違いのペンダント |
| 03 標準寸法 | [固定寸法](http://localhost:5183/?model=standard&seed=42&room=3) | 同じ家具を低い天井で比較 |
| 13 標準寸法 | [窓のある展示室](http://localhost:5183/?model=residence&seed=42&room=13) | 同じ調度を直射光で確認 |
| 02 小部屋 | [仕事机の部屋](http://localhost:5183/?model=residence&seed=42&room=2) | 机と入口の間、壁付け灯の影 |

開発版でシードを省くと再読み込みで配置が変わる。作業中はURLに `seed` を残す。上表の対応は登録済みの10種類ずつでの結果。種類や登録順を変えた後は平面図で選び直す。

<a id="live"></a>
## ワールドに入ったまま増築・模様替えする

[シード42の編集モード](http://localhost:5183/?model=residence&seed=42&rooms=2&edit=1&debugRooms=1) を開く。1号室と2号室があり、3号室の位置は壁で塞がれている。

1. 廊下から入口右の番号札を見る。近くの1室だけに操作ボタンが出る。PCは画面中央を合わせてクリックし、モバイルはタッチ、VRはコントローラーで操作する。
2. 「＋ 3号室」を押す。1号室の右隣が2号室、その次に3号室ができる。追加先は常に末尾。6室を超えると廊下の端に通路ができる。13・25・37室目を追加すると次の階に階段がつながる。
3. 目的の入口で「照明を変更」「家具を変更」「広さを変更」を押す。広さは奥行きと天井高のセットを切り替える。小部屋に収まらない組み合わせは候補から外れる。「使用中」が出たら室内と入口付近から人が離れてから操作する。

通常版は24室。編集モードの初期室数は `rooms`、入口の操作ボタンは `edit=1` で指定する。上限は48室。開発版の変更はページを再読み込みするとリセットされる。XRift上では同じインスタンス・シードの編集モードで共有する。平面図とベイク比較ページは元のシードから生成した配置を表示し、編集中の変更には追従しない。

### ゲーム内イベントから操作する

`World` に `editorRef` を渡すと、入口のボタンを出さずに操作できる。次は `src` 内の別コンポーネントから1室追加する例。入口のボタンも必要なら `editable` を併用する。

```tsx
import { useRef } from 'react'
import { Interactable } from '@xrift/world-components'
import { World, type RoomEditor } from './index.tsx'

export function Example() {
  const editor = useRef<RoomEditor>(null)
  return <>
    <World seed={42} initialRooms={2} editorRef={editor} />
    <Interactable id="extend" interactionText="展示室を追加"
      onInteract={() => editor.current?.add({ type: 'tall', item: 'gallery', lamp: 'track' })}>
      <mesh position={[-5.7, 1.3, 0.05]}>
        <boxGeometry args={[0.4, 0.2, 0.08]} />
        <meshBasicMaterial color="#226555" />
      </mesh>
    </Interactable>
  </>
}
```

| 呼び出し | 動作 |
|---|---|
| `editor.current?.count` | 現在の部屋数。廊下を含まない |
| `editor.current?.add()` | 次の番号にシードから決めた部屋を追加 |
| `editor.current?.change(2, { lamp: 'daylight' })` | 2号室を窓付きの照明に変更 |
| `editor.current?.change(2, { type: 'atrium', item: 'tea', wall: '#ccd9cb', fabric: '#387570' })` | 複数項目を一度に変更。指定していない項目は維持 |

`add` と `change` は `ok`（更新受付）、`occupied`（使用中）、`limit`（上限）、`invalid`（指定や組み合わせの誤り）を返す。`ok` の時点ではベイクが完了していない場合がある。色は6桁の16進数。種類のキーは [plan.ts](../src/samples/residence/plan.ts)、[furniture.ts](../src/samples/residence/furniture.ts)、[lighting.ts](../src/samples/residence/lighting.ts) を参照。共有方法と更新範囲は[内部処理](internals.md#live)に記載している。

<a id="scene"></a>
### シーンツリーの編集

`residence` の [SceneTree](../src/samples/residence/scene.ts) には建物全体の配置と各室の内容が入る。既定の24室なら次の構成になる。

```text
residence  [0, 0, 0]
├─ floor-1  [0, 0, 0]
│  ├─ hall-1
│  ├─ room-1  [-3.55, 0, -3.6]
│  │  ├─ lighting
│  │  └─ furniture
│  ├─ … hall-2、ほか11室
│  └─ stairs-1
└─ floor-2  [0, 8.4, 0]
   ├─ hall-3
   ├─ room-13  [17.75, 0, -3.6]
   └─ … hall-4、ほか11室
```

シーン、グループ、部屋、室内オブジェクトの `position` は親からの **[X, Y, Z]**（m）。Yが上。13号室の床中央は階の高さを足した建物座標 `[17.75, 8.4, -3.6]`、入口は `[17.75, 8.4, -0.2]`。親子の位置は平行移動で合成する。

初期配置は `configureScene` で決められる。以下は全階を同じ親にまとめ、建物をX方向に30 m動かす例。スポーン、階段、当たり判定も移動する。

```tsx
<World seed={42} configureScene={scene => {
  scene.children = [{
    kind: 'group', id: 'wing', position: [30, 0, 0],
    children: scene.children,
  }]
}} />
```

稼働中の変更は `getScene()` が返すコピーを編集し、`setScene()` で確定する。次は既定ツリーの2階を移動する例。1階からの階段はつながらなくなるので、切り離しの動作確認に使う。

```ts
function moveFloor(editor: RoomEditor) {
  const scene = editor.getScene()
  const floor = scene.children.find(node => node.id === 'floor-2')
  if (floor?.kind !== 'group') return
  floor.position[0] += 60
  return editor.setScene(scene)
}
```

- 入口を保つには接続先も同じ距離・方向に動かす。位置がずれると両端が壁になり、元の相対位置に戻すと開通する。別の相手への自動接続や通路の延長は行わない。
- グループの追加や親の変更ができる。既存の階、部屋、廊下、階段のIDと種類は維持する。部屋を増やすには `editor.add()` を使う。増築先は番号に対応する階グループになる。
- 配置はルートを含め128ノードまで。グループ内の子配列は深さ8まで。各位置成分は±1000 m以内。IDの重複や欠落、区画の内側の重なりは `invalid` になる。壁厚や細かな干渉は別途確認する。
- 動かす区画の元の位置や移動先に人がいると `occupied` を返す。室内だけの編集は従来の `getRoom()` と `setRoom()` でも行える。[シーンのテスト](../tests/scene.test.mjs)に再配置と再接続の例がある。

<a id="tree"></a>
### オブジェクトツリーの編集

`residence` の各部屋は室内ツリーのルートになり、ライトマップを1枚持つ。入口の操作で使っている家具・照明セットもノードとして取得できる。以下は上の例で作った `editor` を使い、2号室を机と椅子のある部屋に変える例。

```text
room-2
├─ lighting        天井照明セット
└─ work            作業スペース
   ├─ desk         机
   │  ├─ tea       カップ
   │  └─ lamp      点光源
   └─ seat         椅子
```

```ts
function makeStudy(editor: RoomEditor) {
  const room = editor.getRoom(2)
  if (!room) return 'invalid'
  room.type = 'standard'
  room.wall = '#d6dfd8'
  room.children = [
    { id:'lighting', kind:'lighting', lamp:'parallel' },
    { id:'work', kind:'group', position:[0,0,0.4], children:[
      { id:'desk', kind:'table', size:[1.6,0.8,0.8], color:'#876345', children:[
        { id:'tea', kind:'cup', position:[-0.4,0.8,0], color:'#881133' },
        { id:'lamp', kind:'pointLight', position:[0.4,1.2,0], power:[3,2,1] },
      ] },
      { id:'seat', kind:'chair', position:[0,0,0.9], direction:-1, color:'#228844' },
    ] },
  ]
  return editor.setRoom(room)
}
```

`getRoom(n)` はコピーを返す。次の操作では再び取得し、`room.children.find(o => o.id === 'work')` の `position` を `[1,0,0.4]` に変えて `setRoom(room)` を呼ぶと、机・カップ・光源・椅子がまとめて右へ1 m動く。机だけを動かせば椅子は残る。子配列から取り除くとその配下も消える。空室は `room.children = []` で作れる。`setRoom` は室内に人がいると `occupied` を返す。

| ノードの種類 | 設定 |
|---|---|
| `group` | 親子をまとめる。自身の形状はない |
| `lighting` | `lamp` に既存の照明セット名。`position` でセットを移動。奥壁に固定する `daylight` だけは指定不可 |
| `furniture` | `item` と `fabric` で既存の家具セットを指定。`position` を省くと入口に通路を残す自動配置。指定するとその位置がセットの原点 |
| `table`、`box` | `size` は [幅, 高さ, 奥行き]、`color` は6桁の16進色。底面中心が原点。`box` は `collision` と `shadow` を個別に指定できる |
| `chair`、`cup`、`vase` | `color` を指定。椅子の `direction` は 1 または −1 |
| `plant` | `height` で幹の高さを指定。葉の分だけ上に余裕を取る |
| `pointLight` | `power` は RGB の光量。器具の形が必要なら箱などと同じ親に置く |

- 室内ノードの `position` は親からの **[X, Y, Z]**（m）。部屋直下では床中央が原点。向かいの部屋でも +X と +Z の向きは変わらない。
- 既存セットは各種類につき部屋直下に1つまで。セット内の個々の部品はまとめて生成する。個別に動かしたい家具は例のように独立ノードにする。
- `id` は室内で一意な英数字・ハイフン・アンダースコアで1〜64文字。共有するツリーは1室64ノード、深さ8まで。室外にはみ出す追加物やライトマップに収まらない構成は `invalid` になる。家具同士の干渉や歩行スペースは配置時に確認する。
- `editor.add({ children: [...] })` で新しい部屋にも同じ構成を渡せる。[実行例](../tests/tree.test.mjs)と[内部処理](internals.md#tree)も参照。

<a id="furniture"></a>
## 2. 家具を置く

### まずは展示室に低いベンチを追加する

[furniture.ts](../src/samples/residence/furniture.ts) の `furniture.gallery({ box, print, fabric, cylinder, sphere, triangle })` の本体に次を追記する。ここでの `gallery` は24室版の調度名。旧6室版の [gallery.ts](../src/samples/gallery.ts) はそのまま残す。

```ts
// 展示台の奥、版画の手前に、座面の高さが0.46 mのベンチを置く。
box([0, 0.36, -1.15], [1.65, 0.10, 0.44], fabric)
for (const x of [-0.64, 0.64]) {
  cylinder([x, 0, -1.15], 0.07, 0.36, walnut, solid)
}
```

03と13の両方にベンチが現れる。座面は箱なので衝突と影が既定で有効。円柱の脚には同じ設定を `solid` で明示した。これは静的な家具で、着席操作は含まない。1室だけで試したい場合は[独立モデルの例](#atelier)を使う。

### 上下に部屋を重ねる

各階の12室は同じ平面範囲に置かれる。家具や照明のレシピでは、上階でも床をY=0として作る。階ごとの高さはコンパイル時に自動で加算する。部屋の天井高を8 mより高くする場合は、[stairs.ts](../src/samples/residence/stairs.ts) の `storeyHeight` も天井高に上下のスラブ計0.4 mを加えた値以上にし、段数や歩行勾配を確認する。

[1階の階段前](http://localhost:5183/?model=residence&stairs=1&seed=42) と [2階の15号室前](http://localhost:5183/?model=residence&room=15&seed=42) で上下の廊下を比較できる。[4階建て](http://localhost:5183/?model=residence&rooms=48&stairs=3&seed=42) では3階から4階へ上がる階段前に出る。平屋で同じシードを確認するには `?model=flat&seed=42` を使う。

### 座標の読み方

部屋の床中央を `[0, 0, 0]` とする。単位はm。以下は廊下の北側にある部屋を上から見た図。南側の部屋では入口が図の上辺になる。

```text
              北  Z = −depth/2
      ┌────────────────────────┐
      │          ↑ −Z          │
      │   −X ←───┼───→ +X      │
      │          ↓ +Z          │
      └────────      ──────────┘
              南  Z = +depth/2
                廊下
```

| 層 | 座標 | 何が自動で行われるか |
|---|---|---|
| `furnish()` の家具 | `[X, Y, Z]` | セット内の各部品を配置。抽選時は左右反転を適用 |
| [interior()](../src/samples/residence/interior.ts) の `point` と `box` | `[X, Y, Z]` | セットの向きと原点を反映して区画ローカルに変換 |
| [Builder](../src/compile/space.ts) | `[X, Y, Z]` | 区画ローカルの座標をそのまま使う。Yが高さ |

廊下型モデルは [buildObjects()](../src/samples/residence/objects.ts) で家具の自動配置にだけ入口からの距離と `dx, dz` を使い、床中央基準に直す。南側の部屋ではセットの形状をY軸まわりに180°回す。単体配置の軸は共通。旧データの入口基準の位置 `[右, 上, 奥]` を室直下の位置に移す場合、北側なら `[右, 上, depth/2 - 奥]`、南側なら `[-右, 上, 奥 - depth/2]`。子の相対位置には半奥行きを足さない。

### 家具用の関数早見表

次は [furnish()](../src/samples/residence/furniture.ts) の戻り値にある関数。使う名前を各セットの引数に加える。`x, z` は水平面上の中心。色は `'#b56041'` のように指定する。

| 関数 | 基準点・オプション |
|---|---|
| `box([x, y, z], [幅, 高さ, 奥行き], 色, options)` | yは底面。既定で衝突と影が有効。`sides` で表示する面だけを絞れる |
| `sphere([x, y, z], 半径, 色, options)` | yは中心。楕円体の半径配列は建物軸の `[左右, 上下, 奥行き]` |
| `cylinder([x, y, z], 半径, 高さ, 色, options)` | yは底面。`{ top: 0.08 }` は上面半径を0.08 mにする |
| `disc([x, y, z], 半径, 色, front)` | 片面。既定は上向き、`true` で入口向き |
| `triangle(a, b, c, 色)` | 各点を `[x, y, z]` で渡す。正面から見て反時計回り。左右反転時の頂点順は自動補正 |
| `table([x, y, z], [幅, 高さ, 奥行き], 色?)` | 脚の下端から天板上面までが高さ |
| `chair([x, y, z], direction)` | 背もたれは既定で−Z側、−1で+Z側 |
| `plant([x, y, z], h)` | 葉はhより上まで広がる。天井と照明を確認する |

**見た目、衝突、影を決める。** `collision` は移動を止め、`shadow` は直射光とAOを遮る。球と円柱はどちらも既定で無効。衝突を付けると外接箱、影を付けると曲面を使う。円盤と三角形は受光面だけを作る。

- テーブルや大きい展示物には `{ collision: true, shadow: true }` を使う。`furniture.ts` の `solid` がこの設定。
- 小さな飾りには `trim`、影だけ必要なら `{ collision: false, shadow: true }`。細いパーツをすべてコライダーにすると歩行を妨げやすい。
- 発光面用の `glow` は `finish: 'unlit'`、衝突・遮蔽なし。[interior.ts](../src/samples/residence/interior.ts) から必要な定数をインポートする。

<a id="lighting"></a>
## 3. 照明と窓

[lighting.ts](../src/samples/residence/lighting.ts) の `lighting` に照明セットがある。たとえば既存の `pendant` メソッドを次の内容に差し替えると、中央の1灯を左右2灯にできる。シード42では [07](http://localhost:5183/?model=residence&seed=42&room=7) と [18](http://localhost:5183/?model=residence&seed=42&room=18) で高さの違いを確認できる。

```ts
pendant({ pendant, lampY }) {
  for (const x of [-1.15, 1.15]) {
    pendant([x, lampY(2.47), 0], 0.48, [6.5, 3.5, 1.65])
  }
},
```

最後の配列はRGBの光量。元の1灯の光量を2灯に分けた。`lighting.ts` は`floorplan` と `simple` を含む全モデルで共用する。

| 関数 | 置き方と注意点 |
|---|---|
| `pendant([x, y, z], 幅, power)` | 電球の位置を指定。コードは天井まで伸びる |
| `strip([x, y, z], [幅, 高さ, 奥行き], 色, power)` | 発光板の底面中央を指定。例は `parallel` |
| `spot([x, y, z], target, power)` | 照射先も器具と同じローカルXYZで渡す |
| `bulb([x, y, z], power)` | 点光源のみ。器具の表示には `glow` の形状を使う |

- 天井に固定するものは `height`、奥壁はセット内の `-depth/2` を使う。奥行きに比例させたいときは `scale = depth / 6.8` を掛け、吊り高さを調整するときは `lampY(標準の高さ)` を使う。
- 部屋に独自の光源がない場合は廊下灯と環境光で照らす。光源がある場合は[layout.ts](../src/samples/residence/layout.ts) が最初の光を廊下にも渡す。器具に影を付ける場合は、光源が遮蔽物の内側に埋まらないようにする。
- 窓は `buildObjects()` で奥壁に穴を開け、`lighting.daylight` がガラスの衝突、窓枠、発光面、窓光、太陽を加える。[buildObjects()](../src/samples/residence/objects.ts) は照明キーが `daylight` のときだけ穴を開ける。窓の種類を増やす場合はこの条件も更新する。ガラスは `b.solid(min, max, true, false)` で人だけを止める。

<a id="random"></a>
## 4. 抽選に追加する

### 新しい調度と照明を11種類目として登録する

以下は既存の登録を残して追加する例。前節の差し替えを行わなくても使える。調度と照明は独立に抽選されるので、この2つが常にセットになるわけではない。

**手順1**　[furniture.ts](../src/samples/residence/furniture.ts) の `export const furniture = {` の中に次を追加する。

```ts
ceramics({ table, vase, cup, fabric }) {
  table([0, 0, -1], [2.4, 0.82, 0.85])
  vase([-0.58, 0.82, -1])
  cup([0.42, 0.82, -0.95], fabric)
},
```

**手順2**　[lighting.ts](../src/samples/residence/lighting.ts) の `export const lighting = {` の中に追加する。

```ts
twin({ pendant, lampY }) {
  for (const x of [-1.15, 1.15]) {
    pendant([x, lampY(2.47), 0], 0.48, [6.5, 3.5, 1.65])
  }
},
```

**手順3**　`npm test` を実行する。[抽選とベイクのテスト](../tests/residence.test.mjs) は登録済みの家具と照明を読み、出現回数の偏り、組み合わせの網羅、入口の通行とライトマップの収まりを調べる。種類数を変えたときは、固定シードの配置例と寸法別の動作も確認する。

追加後の場所は次で探せる。両方ともオブジェクトの先頭に追加した場合、現行コードでは `/?seed=14&room=3` で確認できる。登録順が違う場合は出力されたURLを使う。

```sh
node --input-type=module <<'JS'
import { plan } from './src/samples/residence/plan.ts'
for (let seed = 0; seed < 100; seed++) {
  const i = plan(seed).findIndex(d => d.item === 'ceramics' && d.lamp === 'twin')
  if (i >= 0) {
    console.log('/?seed=' + seed + '&room=' + (i + 1))
    break
  }
}
JS
```

### 寸法を変える

[plan.ts](../src/samples/residence/plan.ts) の `sizes` が奥行きと天井高の定義。`types` の割り当てが室数を決める。数値を変えるときは次の箇所を一緒に確認する。

1. **入口からの空き**　通常室では最も手前の室内コライダーが入口から2.5 m超、小部屋は1.2 m超。箱なら手前端は `セット原点の入口からの距離 − z − 箱の奥行き/2`。左右方向も `abs(dx + x*mirror) + 幅/2` が室内半幅3.45 mに収まるか確認する。
2. **小部屋の候補**　現行の5セットが対象。`ceramics` は追加しただけでは小部屋に選ばれない。小部屋で試すには候補リストと `dz` 補正、背の高い飾りと吊り灯の間隔を確認する。
3. **新しい寸法タイプ**　`sizes` と割り当ての両方を追加し、[平面図の色と名称](../tests/plan.html)、室数のテスト、大きな部屋の `flexibleDensity` 指定も見直す。標準奥行き6.8 m、天井高3.6 mを変える場合は、照明側の補正式も追う。
4. **幅や部屋数**　幅は室間隔、廊下長、奥壁の幅、仕切り、平面図に関係する。既定の抽選単位は `wings × 6`。実行中の室数は編集モードで変えられる。平面図の表示範囲は1階・2階に各2区画を想定している。幅や区画数を変える場合は `layout.ts`、`lighting.ts`、`tests/plan.html`、テストを合わせて調整する。

<a id="atelier"></a>
## 5. 独立した展示室を壁から作る

ここからは前の例を適用していない状態でも進められる。**新しいモデル `atelier` にだけ、前室と展示室を1つずつ作る。** 既存の5モデルと同じ可視判定、ベイク、Rapierの処理を使う。以降のファイル名はプロジェクト直下からの相対パス。

```text
            X = −3.45        0          +3.45
 Z = −7.0   ┌─────────────────────────────┐
            │           奥壁              │
            │      ●           ●          │  room-1
            │    台座と球   台座と球      │
 Z = −0.2   ├─────────           ─────────┤  開口 3.4 × 2.85 m
 Z =  0.0   │             ↑               │
            │             ↑               │  hall-1
 Z =  2.9   │          room=1の開始位置  │
 Z =  3.6   └─────────────────────────────┘
```

### 5.1　`src/samples/atelier.ts` を新規作成する

```ts
import type { Floor } from '../compile/rooms.ts'
import { Builder } from '../compile/space.ts'
import { interior, ivory } from './residence/interior.ts'
import { fixtures, lighting } from './residence/lighting.ts'

export function atelier(seed: number): Floor {
  const hall = new Builder(), room = new Builder(), shell = new Builder()
  const h = 3.6, entry = -0.2, depth = 6.8, back = entry - depth
  const left = -3.45, right = 3.45
  const halfDoor = 1.7, doorHeight = 2.85

  // 床と天井の衝突は連続した箱。見える面は区画別にする。
  shell.solid([left, -0.2, back], [right, 0, 3.6])
  shell.solid([left, h, back], [right, h + 0.2, 3.6])
  function section(b: Builder, z0: number, z1: number) {
    b.face([left, 0, z0], [right, 0, z1], 2, '#cec6b7', 'stone')
    b.face([left, h, z0], [right, h, z1], -2, ivory)
    b.wall('x', left - 0.1, z0, z1, h, [1], ivory)
    b.wall('x', right + 0.1, z0, z1, h, [-1], ivory)
  }
  section(hall, 0, 3.6)
  section(room, back, entry)
  hall.wall('z', 3.7, left, right, h, [-3], ivory)

  // 壁厚0.2 m。室内から見える面は−Z、入口の側面と外側は前室へ。
  shell.wall('z', entry / 2, left, right, h, [-3, 3], ivory,
    [{ offset: 0, width: halfDoor * 2, height: doorHeight }])
  for (const face of shell.space.faces) {
    const owner = face.normal === -3 ? room : hall
    owner.space.faces.push(face)
  }
  hall.face([-halfDoor, 0, entry], [halfDoor, 0, 0], 2, '#cec6b7', 'stone')

  // 建物座標で作る例なので、室内用の原点に床中央を指定する。
  room.wall('z', back - 0.1, left, right, h, [3], '#b8cccd')
  const inside = interior(room, [right-left, h, depth], [0, 0, entry-depth/2])
  lighting.pendant(fixtures(inside))
  hall.space.lights.push({
    kind: 'point', position: [0, 3.1, 1.8], power: [5, 5.6, 6],
  })
  const color = seed % 2 ? '#387570' : '#bf593d'
  for (const x of [-1.25, 1.25]) {
    inside.box([x, 0, -0.7], [0.95, 0.9, 0.95], ivory)
    room.sphere(inside.point([x, 1.3, -0.7]), 0.4, color,
      { collision: true, shadow: true })
  }

  // 共有の遮蔽物は各ベイクに必要。物理用の箱は全体に1回だけ登録。
  for (const b of [room, hall]) b.space.blockers.push(...shell.space.blockers)
  return {
    rooms: [
      { id: 'hall-1', bounds: { min: [left, 0, entry], max: [right, h, 3.6] }, space: hall.space },
      { id: 'room-1', bounds: { min: [left, 0, back], max: [right, h, entry] }, space: room.space },
    ],
    portals: [{
      from: 'hall-1', to: 'room-1', axis: 2, sign: -1,
      min: [-halfDoor, 0, entry], max: [halfDoor, doorHeight, entry],
    }],
    colliders: [...shell.space.colliders, ...hall.space.colliders, ...room.space.colliders],
  }
}
```

この例は区画ごとに光源を置き、区画間の光の受け渡しは省いた。24室版と同じ近似を使う場合は、両区画の光源を作った後で [makeRoom() の末尾](../src/samples/residence/layout.ts) を参考に代表光を追加する。

### 5.2　モデルを登録する

[models.ts](../src/samples/models.ts) で `atelier` をインポートし、`models` に加える。`Model` 型とURLで選べる名前は登録内容から決まる。

```ts
import { atelier } from './atelier.ts'

// 既存の登録に atelier を追加
export const models = {
  residence,
  simple,
  flat: (seed: number) => residence(seed, 'flat'),
  standard: (seed: number) => residence(seed, 'standard'),
  gallery,
  atelier,
}
```

[展示室を開く](http://localhost:5183/?model=atelier&seed=42&room=1&debugRooms=1)。前室から正面を向き、2つの球の間を通れることを確認する。シード42で赤茶、43で緑になる。配布時は呼び出し側で `<World model="atelier" seed={42} startRoom={1} />` を指定できる。

開発補助ページの [plan.html](../tests/plan.html) は24室専用。[bake.html](../tests/bake.html) は登録したモデルを選んでCPUとGPUの結果を比較できる。

### 5.3　図面と判定の整合を確認する

- `wall(axis, at, start, end, height, sides, color, holes)` の `at` は壁厚の中心。`axis` は壁に垂直な軸。`offset` は壁の長さの中央からの変位。`bottom` を省略すると床から開く。
- `face` の法線は `+1 / −1` が±X、`+2 / −2` が±Y、`+3 / −3` が±Z。室内に向ける。床は+2、天井は−2。`face` だけでは衝突も影も作られない。
- `Portal` の `min` と `max` は開口面の両隅。上の例ではZを両端とも−0.2にそろえる。開口の幅と高さは壁と同じ変数を使う。
- 既定では先頭区画の端から1 m内側で+X方向を向く。`startRoom={1}` を指定するとZ方向の入口中央から3.1 m手前にスポーンする。前室にその余地を残す。X方向の入口から開始する設計では [spawn.ts](../src/runtime/spawn.ts) の位置と向きの算出も変える。
- `fixtures()` は幅6.9 mの部屋に合わせて奥壁を作る。幅を変える場合は半幅と壁厚を渡せるようにするか、奥壁を別に作る。奥壁の重複に注意する。

次のコマンドは追加したモデルの入口、床、台座とベイク予算を確認する。`npm test` の既存テストは新規モデルを自動で網羅しない。

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { models, selectModel } from './src/samples/models.ts'
import { unwrap } from './src/lighting/atlas.ts'
import { samples, trace } from './src/lighting/bake.ts'
assert.equal(selectModel('atelier'), 'atelier')
const f = models.atelier(42)
assert.equal(f.rooms.length, 2)
assert.equal(trace(f.colliders, [0, 1.6, 2.9], [0, 0, -8]), 1)
assert.ok(trace(f.colliders, [0, 0.1, -0.1], [0, -0.2, 0]) < 1)
assert.ok(trace(f.colliders, [1.25, 0.6, -1], [0, 0, -4]) < 1)
for (const { id, space } of f.rooms) {
  const size = unwrap(space.faces).size
  const B = Math.max(1, space.blockers.length)
  const L = Math.max(1, space.lights.flatMap(samples).length)
  const uniforms = 2 * B + 3 * L + 24
  console.log(id, { size, uniforms })
  assert.ok(size <= 640 && uniforms <= 224)
}
JS
```

<a id="check"></a>
## 6. 検証とトラブル対応

```sh
npm run typecheck
npm test
npm run build
```

| 確認項目 | 方法と合格の目安 |
|---|---|
| 再現性 | 同じモデル、シード、部屋番号で再読み込みし、配置が変わらない |
| 歩行 | 廊下の両側から各室に入り、家具の脇を通って戻る。小部屋では入口付近を横に移動する。床の継ぎ目に段差がない |
| 表示 | `&debugRooms=1` の `visible` ログを見る。入口付近で振り返り、`&culling=0` と比較して壁や床が欠けない |
| 面の重なり | 開発版は生成・編集時に自動検査する。[階段前で検査](http://localhost:5183/?model=residence&stairs=1&seed=42&debugRooms=1) して、コンソールの `face check OK` を確認する。個別テストは `node --test tests/overlaps.test.mjs` |
| 光と影 | ワールドの `?room=3` に対し、[ベイク比較](http://localhost:5183/tests/bake.html?seed=42&room=room-3)は `room=room-3`。PASSを確認し、実際の画面でも接地影と窓枠の影を見る |
| 配布用ビルド | ビルド後に[プレビュー](http://localhost:5183/tests/preview.html)で既定モデルを確認。独立モデルはプレビューの `h(World)` にもモデルを指定する |
| Quest | HTTP用と別の空きポートで `npm run dev:vr -- --port 5184` を起動し、表示されたHTTPSのLAN URLを使う。両眼で出入口を横切り、精細化中と完了後を比較する |

### 症状から調べる箇所

| 症状 | 最初に確認すること |
|---|---|
| 入口が見えるのに通れない | 開口を横切る `solid`、家具の外接箱、`wall` の `bottom` と幅。ポータルは衝突を取り除かない |
| 入ると壁や床が消える | 区画の `bounds`、面の所属、法線、開口の `axis / sign`。反対側の廊下でも試す |
| 照明器具だけ明るい | `unlit` と光源が両方あるか、光源を器具の遮蔽箱に入れていないか |
| 家具が浮いて見える | `box` と `cylinder` の底面、`sphere` の中心、`shadow`、床までの距離 |
| 壁の影が粗い | 簡易ベイクが終わったか、壁の `flexibleDensity` と面積、不要な裏面がアトラスを占有していないか |
| 境界で壁がちらつく | `[Light Studies] overlapping faces` の `a` と `b` は「区画ID#space.facesの添字（0始まり）」。`min` と `max` が重なった範囲、`separation` が面間の距離（m）。[境界の処理](internals.md#廊下隣室入口の境界)を参考に、表示面を接合線で分ける |
| GPU指定でもCPUになる | `bake ready` の方式と直前の警告を見る。遮蔽物数、線状灯のサンプル数、端末のuniform上限を確認する |
| 24室のテストが失敗する | 組み合わせ数、入口の空き、室内寸法、640角とuniform 224の基準を順に確認する。失敗したシードを固定して再現する |

詳細な計算式、描画とベイクの優先順位、テストが保証する範囲は[内部処理ドキュメント](internals.md)を参照。
