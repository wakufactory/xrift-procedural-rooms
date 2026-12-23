# フロアプランJSONで部屋を作る

[ワールドと建物の作り方](world.md) に続いて、ここでは各階の間取りを扱う。本棟と別棟の1階は [plan.json](../src/samples/floorplan/plan.json)、本棟の2階は [upper.json](../src/samples/floorplan/upper.json)。廊下を含めて1室が1枚のライトマップを持つ。

| やりたいこと | 読むところ |
|---|---|
| 最初の2区画を作り、歩いて確かめる | [作業手順と貼り付け用JSON](#start) |
| 壁をそろえ、ドアや窓を開ける | [座標・寸法・開口](#layout) |
| 部屋を一式で飾る | [家具10セットと照明9セット](#presets) |
| 机にカップを載せる、点光源を足す | [単体オブジェクトと親子関係](#objects) |
| 家具や照明を自作する | [JSONでの組み立て](#compose)・[TypeScriptでの登録](#extend) |
| 生成の流れや対応範囲を調べる | [Object Treeへの変換](#tree)・[制約](#limits)・[エラーと確認手順](#check) |

<a id="start"></a>

## 1. まず廊下と1室を作る

1. プロジェクト直下で初回は `npm ci`、以降は `npm run dev` を実行する。以下のリンクはポート5183を想定。別のポートで起動したら表示されたURLに読み替える。
2. [間取りエディター](http://localhost:5183/editor/floorplan.html) の左欄を下のJSONで置き換える。右の平面図に2区画・1開口が出る。白は室内ドア、緑は屋外ドア、青は透明窓、紫は不透明窓、橙は開始位置。下の「変換後の Object Tree」で各室の子も確認できる。
3. 「3Dで歩く」で廊下から入る。左手の入口を通り、机、カップ、窓からの光を確認する。ブラウザーの「戻る」で編集を続ける。
4. この例を単独で配布する場合は「JSONを保存」で得た間取りを [world.json](../src/samples/floorplan/world.json) 全体と置き換える。複数階に組み込む場合は [設計図の登録と参照](world.md) を参照。サンプル本棟の1階だけを変更するときは階段の接続先も合わせる。
5. [ファイルから3D表示](http://localhost:5183/?model=floorplan) で確認する。公開時は [src/config.ts](../src/config.ts) で `model: 'floorplan'` を選び、[ビルドと公開の手順](../README.md#publish)に進む。

```json
{
  "id": "study",
  "floorHeight": 3.6,
  "wallThickness": 0.2,
  "rooms": [
    {
      "id": "hall",
      "position": [0, 1.5],
      "size": [8, 3],
      "doors": [{ "side": "north", "offset": 1, "width": 1.8, "height": 2.4 }],
      "objects": [{ "id": "lamp", "kind": "lighting", "lamp": "cascade" }]
    },
    {
      "id": "room-1",
      "position": [1, -3.5],
      "size": [7.1, 7],
      "wall": "#bbd5d0",
      "windows": [{ "side": "west", "width": 3, "bottom": 0.8, "height": 2 }],
      "objects": [
        { "id": "lamp", "kind": "lighting", "lamp": "pendant", "position": [0, 0, -1] },
        {
          "id": "desk", "kind": "table",
          "position": [0, 0, -1], "size": [2, 0.8, 1], "color": "#966746",
          "children": [
            { "id": "mug", "kind": "cup", "position": [0.6, 0.8, 0.15], "color": "#faf0d5" }
          ]
        },
        { "id": "seat", "kind": "chair", "position": [0, 0, 0], "direction": -1, "color": "#326465" }
      ]
    }
  ]
}
```

<a id="layout"></a>

## 2. 座標・寸法・開口

### プレビューで座標を読む

平面図の上辺はX座標、左辺はZ座標。破線は X = 0 と Z = 0 を示す。グリッドは通常1 m間隔で、広い間取りや小さい画面では自動で間隔が広がる。現在の間隔は「グリッド」の横に表示され、チェックを外すと方眼と目盛りを隠せる。

マウスを動かすか図をタップすると、十字線の位置を小数第2位まで表示する。「全体」はワールドの座標。室内では緑のマーカーを原点に、建物の回転を戻した室内座標も表示する。室内の X、Z は部屋直下の家具の `position: [X, 0, Z]` にそのまま使える。図は常にm単位。

### 位置は床中央、寸法は壁芯間

上から見て右が東（+X）、下が南（+Z）。高さは床から上（+Y）。旧 xrift-building と同じく、壁の厚みの中央を「壁芯」とする。部屋の中心を `[x, z]`、大きさを `[w, d]` とすると、四辺は次の位置になる。

| `side` | 壁芯 | `offset` が正のときの開口中心 |
|---|---|---|
| `north` 北 | Z = z − d/2 | 東へ。X = x + offset |
| `south` 南 | Z = z + d/2 | 東へ。X = x + offset |
| `east` 東 | X = x + w/2 | 北へ。Z = z − offset |
| `west` 西 | X = x − w/2 | 北へ。Z = z − offset |

上の例では、廊下の北壁は Z = 1.5 − 3/2 = 0、書斎の南壁は Z = −3.5 + 7/2 = 0。廊下から東に1 mずらしたドアの中心は建物座標の **[1, 0]** で、書斎側では南壁の中央になる。書斎の奥行きを8 mにするなら、中心も `[1, -4]` にして南壁を保つ。部屋同士の間に壁厚分の隙間を空けると接続できない。

### 入力項目

| 場所 | 項目 | 指定と省略時の値 |
|---|---|---|
| 全体 | `rooms` | 必須。1室以上の配列。先頭の室の西側の壁芯から1 m、奥行き中央で東向きに開始 |
| 全体 | `id` / `unit` | シーン名は `floorplan`、建築寸法の倍率は1。cmで入力するなら0.01 |
| 全体 | `floorHeight` / `wallThickness` / `slabThickness` | 天井高3.2 m、壁厚0.2 m、床と天井のスラブ厚0.15 m。すべて正数 |
| 部屋 | `id` / `position` / `size` または `areas` | 階内で一意の室名、原点の `[X,Z]`、壁芯間の `[幅,奥行き]`。各寸法は壁厚より大きくする。複数の矩形は [areas の例](world.md) を参照 |
| 部屋 | `height` / `wall` | 室ごとの天井高と四壁の色。省略時は `floorHeight` と `#f3eee3` |
| 部屋 | `doors` / `windows` / `objects` | それぞれ開口、窓、室内ノードの配列。省略時は空 |
| 開口 | `side` / `width` | 必須。上表の壁名と正の幅 |
| 開口 | `offset` / `height` / `bottom` | 壁中央からの横ずれ、高さ、床から下端まで。ドアは順に0、2.15、0 m。窓は0、1.05、1.05 m |
| ドア | `exterior` | `true` で屋外につなぐ。省略または `false` で隣室につなぐ |

**単位の注意**　`unit` は明示した建築寸法、部屋の位置、開口に掛かる。既定値と `objects` 内の位置・寸法は常にm。例えば `"unit": 0.01` で部屋を `[710, 700]` と書いても、机の高さは `0.8` と書く。

### ドアと窓を配置する

同じ部屋で透明窓と不透明窓を混ぜられる。下の例は北側から外が見え、東側は内外のどちらからも見通せない。どちらも採光と衝突の設定は同じ。

```json
{
  "windows": [
    { "side": "north", "width": 2.4, "transparent": true },
    { "side": "east", "width": 1.2, "transparent": false }
  ]
}
```

`transparent` は窓だけに指定できる真偽値。省略時は [config.ts](../src/config.ts) の `transparentWindows`（既定 `true`）を使う。開発中は `?windows=opaque` または `?windows=transparent` で既定値を変更できる。個別指定を優先する。

- 室内ドアは片側の部屋だけに書く。隣室側の位置を自動計算し、両方の壁、敷居、コライダー、カリング用の開口（Portal）をそろえる。両室に同じ建物座標・寸法で書いても1開口にまとめる。
- 両側とも `abs(offset) + width / 2 < (壁の長さ − 壁厚) / 2`、`bottom + height < 天井高` とする。ドアの下端は必ず0。開口の横範囲が重なったり端どうしが接したりする配置は、高さを変えても使えない。
- 窓は外壁のみに設ける。細い縁、通り抜け防止のコライダー、縦方向に広がるベイク光源ができる。透明窓は薄い青で、不透明窓は内側が乳白色、外側が青灰色。窓幅を広げても光源の出力は固定で、窓1つにつき `[3, 4, 5]`。
- 部屋指定の開発URL `?model=floorplan&room=1` を使うなら、入る側の室に `room-1` と名付け、廊下側にドアを書く。検索対象は Portal の行き先が `room-N` または末尾が `/room-N` の最初の室。任意のIDの室は通常の入口から歩いて確認する。

<a id="outside"></a>

### 屋外へ出るドアを作る

[サンプル](../src/samples/floorplan/plan.json) では廊下 `hall` の南壁中央に幅2.4 mの屋外ドアがある。上の2区画の例でも、`hall.doors` に次の要素を追加すると同じ出口ができる。

```json
{ "side": "south", "width": 2.4, "height": 2.5, "exterior": true }
```

- `side` と `offset` の規則は室内ドアと共通。開口幅の一部でも隣室の壁に接するとエラーになる。平面図では緑の線が出口。室内から屋外へ、そのまま歩いて往復できる。
- 屋外ドアは地上階のみ。地面とコライダーは全棟共通で、地面サイズを省略すると次の配置になる。全室を囲む矩形の外側3 mまでが石畳、建物を囲む矩形から100 mまでの残りが芝地。外周には落下防止の生け垣がある。シーン全体を移動すると地面も追従する。
- 屋外ドアからの光は室内のライトマップに焼き込む。外壁・屋根・地面は従来の石畳と不透明面の2メッシュで描く。透明ガラスは全棟で1メッシュにまとめ、不透明窓は外面を外壁にまとめて内面を別の1メッシュで描く。窓専用のライトマップは持たない。屋外からは視野内のドアと透明窓をたどって室内の描画対象を決める。
- `npm run build` 後、開発サーバーの [屋外テスト](http://localhost:5183/tests/preview.html?outside=1) でサンプルを南側から確認できる。テストは付属の間取りを前提に地面と開口の当たり判定を検査する。

<a id="presets"></a>

## 3. 既存の家具・照明セットを使う

最初の例の **room-1 の `objects` 配列全体** を次の配列に差し替える。廊下側の `objects` はそのまま残す。

```json
[
  { "id": "seating", "kind": "furniture", "item": "lounge", "fabric": "#386968" },
  { "id": "ceiling", "kind": "lighting", "lamp": "track" }
]
```

`furniture` と `lighting` は室の直下に各1つまで。どちらか一方でもよい。**壁厚0.2 m、部屋の size [7.1, 7]、天井高3.6 m** なら、下表の家具10種 × 照明9種の全90通りで形状生成とライトマップの配置を確認済み。確認用の室には開口・追加小物・配置ずれを含めていない。入口や窓を塞がないかは配置ごとに確認する。

### 家具の `item`

`fabric` は必須の差し色。布以外に本や展示物などにも使われる。木や金属など固定色の部分はそのまま残る。セットの原点は室の床中央。`position` で基準点を動かす。例えば `dining` は食卓の底面中央が基準点で、`[0, 0, 0.3]` なら食卓と椅子が一緒に南へ30 cm移動する。入口の向きによる自動回転はない。

| `item` | 主な内容 | 幅 × 奥行きの目安（m） |
|---|---|---|
| `lounge` | ソファ、ローテーブル、鉢植え | 5.8 × 4.4 |
| `library` | 本棚、読書机、椅子 | 4.0 × 5.5 |
| `dining` | 食卓、椅子4脚、食器、花瓶 | 2.9 × 2.7 |
| `bedroom` | ベッド、両脇の台とランプ形状 | 4.5 × 4.3 |
| `piano` | ピアノ、楽譜、長椅子 | 3.7 × 4.0 |
| `studio` | 作業机、モニター、椅子、鉢植え | 5.7 × 2.8 |
| `stereo` | オーディオラック、スピーカー | 4.9 × 5.0 |
| `gallery` | 絵、展示台、立体作品 | 4.0 × 4.9 |
| `garden` | 鉢植え5つ、台、クッション | 5.7 × 5.2 |
| `tea` | 座卓、茶器、座布団、格子 | 4.7 × 4.5 |

目安は移動量ゼロ、壁厚0.2 mで生成した家具の外接範囲から求めた壁芯間寸法を0.1 m単位で切り上げた値。通路・照明・開口の余裕は含まない。家具は部屋の寸法に合わせて縮小されない。`gallery` の展示壁は高さ2.61 m。小さい部屋では後述の単体配置が便利。

### 照明の `lamp`

照明も `position` でセット全体を移動する。机と `pendant` に同じ `[X, 0, Z]` を指定すると真上に吊れる。Yはセットが決めた高さへの加算量。天井に接する器具を上に動かすと室外エラーになる。電球自体の高さを直接指定するなら `pointLight` を使う。器具の形や出力は [lighting.ts](../src/samples/residence/lighting.ts) に定義され、奥行きや天井高に応じて一部の位置・出力が変わる。

| `lamp` | 見え方と配置の注意 |
|---|---|
| `pendant` | 暖色の吊り灯1灯。机の上などに使う |
| `track` | 北側を照らすスポット3灯。レール幅4.62 m |
| `sunset` | 北側に夕色の発光パネルと光源3つ。北壁の開口を塞がないようにする |
| `split` | 暖色と寒色の吊り灯が左右に1灯ずつ |
| `canopy` | 格子付きの面状天井灯。ベイクには線光源を使う |
| `sconces` | 左右に各2灯。内幅6.9 mを想定。広すぎると壁から離れる |
| `parallel` | 奥行き方向に走る寒色のライン照明2本 |
| `cascade` | 高さを変えた小さな吊り灯5灯 |
| `border` | 暖色と寒色のライン照明4本。横の器具は幅5.32 m |

`daylight` は固定寸法の奥壁と窓を使う別モデル用なので、JSONでは `windows` を使う。家具セットに含まれるランプ形状は光を出さない。暗いときは照明セットや `pointLight` を足す。

<a id="objects"></a>

## 4. 単体の家具や点光源を置く

単体の `position` は **床中央からの [X, Y, Z]**。机や箱の原点は底面中央。上の例の机は部屋の中央から北へ1 m、天板の上面は床から0.8 mにある。子のカップには机の高さを足して `[0.6, 0.8, 0.15]` を指定した。部屋内でのカップの位置は `[0.6, 0.8, -0.85]`。机の移動には追従するが、天板の高さを変えたら子のYも調整する。

各ノードには `id` と `kind` が必要。`position` の省略時は原点。`children` に親からの相対位置で子を並べられる。色はすべて `"#rrggbb"`。下表の寸法はm。

| `kind` | 追加する項目 | 使い方 |
|---|---|---|
| `group` | なし | 自身は描画せず、子をまとめて移動 |
| `table` | `size`, `color` | `[幅, 高さ, 奥行き]`。各値0.2〜12。天板と脚を生成 |
| `chair` | `color`、任意の `direction` | 1（既定）で背もたれが北、−1で南。北側の机に向かって座るなら −1 |
| `plant` | `height` | 0.54より大きく8以下。葉先は指定高より約0.42 m高い |
| `vase` / `cup` | `color` | 花付きの花瓶、受け皿付きのカップ。寸法は固定 |
| `box` | `size`, `color`、任意の `collision`, `shadow` | `[幅, 高さ, 奥行き]`。各値0.001〜12。衝突とベイク遮蔽はどちらも既定で有効 |
| `pointLight` | `power` | 光源の中心を `position` で指定。器具の形状は付かない。RGB各0〜100のベイク用強度 |

例えば最初の書斎で、既存の `objects` に次の1要素を足すと机の左上に暖色の光が加わる。`power` の3成分を同じ比率で増減すると、色味を保って強さを調整できる。

```json
{ "id": "desk-fill", "kind": "pointLight", "position": [-0.7, 1.45, -1], "power": [2.4, 1.5, 0.8] }
```

`shadow: false` は、その箱を直射光とAOの遮蔽物から外す。箱の表面には引き続き光と影が焼き込まれる。`collision: false` は当たり判定だけを外す。飾りの細い棒などには両方を無効にするとよい。

<a id="compose"></a>

## 5. JSONだけで新しい家具と照明を組み立てる

次の例は小さな飾り台に、支柱と笠のあるスタンドを載せる。最初の書斎の `objects` に1要素として追加できる。台は歩行を遮り、支柱と笠には当たり判定を付けない。光源は笠の下に置き、遮蔽物に埋まらないようにする。

```json
{
  "id": "lamp-table", "kind": "group", "position": [2.1, 0, -1.8],
  "children": [
    { "id": "base", "kind": "box", "position": [0, 0, 0], "size": [0.7, 0.62, 0.55], "color": "#83533c" },
    { "id": "stem", "kind": "box", "position": [0, 0.62, 0], "size": [0.04, 0.54, 0.04], "color": "#b58b51", "collision": false, "shadow": false },
    { "id": "shade", "kind": "box", "position": [0, 1.16, 0], "size": [0.43, 0.16, 0.32], "color": "#fee3ae", "collision": false },
    { "id": "bulb", "kind": "pointLight", "position": [0, 1.08, 0.08], "power": [1.4, 0.8, 0.4] }
  ]
}
```

親の `position` を変えると台・器具・光源が一緒に移動する。複製するときは親子すべてのIDを変える。笠は通常の受光面なので、自ら光って見える球や円盤を使う場合は次の方法に進む。

<a id="extend"></a>

## 6. TypeScriptで再利用できる家具と照明を追加する

以下は**新たに登録する例**。現在の `plan.json` に `reading` や `twin` だけを書いても認識されない。セットの名前は登録先のオブジェクトのキーから取得する。既存の `furniture` と `lighting` の仕組みを使うので、セット名の追加だけなら型やJSON検査の列挙を手で増やす必要はない。

### JSONと生成関数の座標

[室内の生成関数](../src/samples/residence/interior.ts) も JSON も、親からの位置は `[X, Y, Z]`、寸法は `[幅, 高さ, 奥行き]`。室の直下では床中央、セット内ではセットの `position` が原点。右が +X、上が +Y、平面図の下が +Z。室の奥行きを変えても原点からの距離は変わらない。

| 室中央より北へ0.7 mに机を置く | 指定例 |
|---|---|
| JSONの単体配置 | `position: [0, 0, -0.7]`、`size: [1.6, 0.75, 0.8]` |
| 床中央に置いたセット内の机 | `table([0, 0, -0.7], [1.6, 0.75, 0.8])` |
| 同じセット内で天板中央を参照 | `point([0, 0.75, -0.7])` |

**旧データの移行**　単体配置はそのまま使える。以前の家具セットと同じ場所に置くには、`position` の Z に「室の内寸奥行き ÷ 2 − [セットごとの旧基準距離](../src/samples/residence/objects.ts)」をmで加える。例えば内寸6.8 mの `dining` は 3.4 − 3.96 = −0.56 m。旧関数の `(x, d, y)` は、セット内で `[x, y, 旧基準距離 - d]` と書ける。

### 家具セット `reading` を追加する

[src/samples/residence/furniture.ts](../src/samples/residence/furniture.ts) の `export const furniture = {` の中に、既存の `lounge` と同じ階層で次のメソッドを加える。末尾のカンマも含める。

```ts
reading({ table, chair, cup, fabric }) {
  table([0, 0, 0], [1.6, 0.75, 0.8])
  chair([0, 0, 0.9], -1)
  cup([0.52, 0.75, 0], fabric)
},
```

- `table([x, y, z], [幅, 高さ, 奥行き], 色?)` は天板と脚を作る。`chair` はセットの `fabric` を座面に使う。
- 自作形状には `box([x, y, z], [幅, 高さ, 奥行き], 色, オプション?)`、`sphere`、`cylinder`、`disc`、`triangle` も使える。箱と円柱のYは底、球のYは中心。球・円柱は必要に応じて `{ collision: true, shadow: true }` を指定する。円盤・三角形は表示面だけを作る。
- ヘルパーは [furnish()](../src/samples/residence/furniture.ts) が返す。新しい共通部品は同関数内で定義し、最後の戻り値に加える。低レベルの形状生成は [Builderのリファレンス](builder.md) を参照。

### 照明セット `twin` を追加する

[src/samples/residence/lighting.ts](../src/samples/residence/lighting.ts) の `export const lighting = {` の中に加える。小さな乳白色の球を2つ吊り、各中心にベイク用の点光源を置く。`glow` と `iron` は既にこのファイルでインポートされている。

```ts
twin({ b, point, bulb, height }) {
  const y = height - 0.65
  for (const x of [-0.48, 0.48]) {
    b.cylinder(point([x, y + 0.12, 0]), 0.012, 0.53, iron)
    b.sphere(point([x, y, 0]), 0.12, '#fff0cd', glow)
    bulb([x, y, 0], [4.8, 3.4, 2.1])
  }
},
```

`b.sphere(..., glow)` は影を落とさず一定色で見える発光面を作る。周囲の明るさは `bulb` が作る。`point` は配置用の座標変換で、`bulb` は内部で同じ変換を行う。部屋を移動しても追従するよう、建物全体の座標を加算しない。

| [fixtures()](../src/samples/residence/lighting.ts) の関数 | 用途 |
|---|---|
| `bulb([x, y, z], power)` | 器具を伴わない点光源 |
| `pendant([x, y, z], 幅, power)` | 電球の位置を指定。コードは天井まで伸びる |
| `strip([x, y, z], [幅, 高さ, 奥行き], 色, power)` | 底面中央に合わせた発光板と長辺方向の線光源 |
| `spot([x, y, z], [tx, ty, tz], power)` | 器具と照射先を同じローカル座標で指定 |

登録後は書斎の `objects` を次の配列に差し替える。机だけ、照明だけを既存セットと入れ替えて試すこともできる。

```json
[
  { "id": "furnishing", "kind": "furniture", "item": "reading", "fabric": "#306663" },
  { "id": "lights", "kind": "lighting", "lamp": "twin" }
]
```

**別モデルへの影響**　両方の登録先は `residence` と共通。[ランダム生成](../src/samples/residence/plan.ts) と [編集ボタン](../src/samples/residence/RoomControls.tsx) もキーを列挙する。追加により同じシードでの組み合わせが変わり得る。小部屋用家具の候補だけは `compactItems` で別に絞る。家具と照明の登録数が異なるとランダム配分の前提にも影響するため、[組み合わせのテスト](../tests/residence.test.mjs) を実行する。

#### 既存のランダムワールドの配置を維持する場合

新セットを `floorplan` で使い、`residence` の抽選順と操作パネルを維持したい場合は、登録名と抽選候補を分ける。上の2セットをそのまま追加すると、シード42の3号室は `gallery + cascade` から別の組み合わせになり、[保存・復元テスト](../tests/tree.test.mjs) の前提が変わる。次の手順で元の候補と順序を固定できる。

1. [plan.ts](../src/samples/residence/plan.ts) の `plan()` の外に次の配列を追加する。

```ts
export const residenceItems: (keyof typeof furniture)[] = [
  'lounge', 'library', 'dining', 'bedroom', 'piano',
  'studio', 'stereo', 'gallery', 'garden', 'tea',
]
export const residenceLamps: (keyof typeof lighting)[] = [
  'daylight', 'pendant', 'track', 'sunset', 'split',
  'canopy', 'sconces', 'parallel', 'cascade', 'border',
]
```

2. 同ファイルの `plan()` 内の `items` と `lamps` を次の2行に置き換える。`shuffle` は配列を書き換えるので呼び出しごとにコピーする。

```ts
const items = shuffle([...residenceItems])
const lamps = shuffle([...residenceLamps])
```

3. [RoomControls.tsx](../src/samples/residence/RoomControls.tsx) の `furniture` と `lighting` のインポート、`Object.keys` で作る `items` と `lamps` の2行を外し、`import { residenceItems as items, residenceLamps as lamps } from './plan.ts'` を使う。`types` は残す。
4. [residence.test.mjs](../tests/residence.test.mjs) でも `furniture` と `lighting` のインポートを外し、`plan.ts` から両配列をインポートする。`const themes = { item: residenceItems, lamp: residenceLamps }` にして抽選候補全体の検査を続ける。新セットは [floorplan.test.mjs](../tests/floorplan.test.mjs) 側で配置・ベイク対象を検査する。

これは自動抽選と操作パネルに出す候補を分ける方法で、入力できるセット名は両モデル共通のまま。ランダム生成にも新セットを採用する場合は候補に含め、シード変更による既存の間取りと保存データへの影響を確認する。

### 1室に何個も置ける独自の `kind` が必要な場合

例えば幅を指定できるベンチを追加する場合は、セット登録とは独立に以下の3か所を変更する。これで単体の机と同様に親子配置や複数配置が可能になる。

1. [residence/tree.ts](../src/samples/residence/tree.ts) の `Content` に `| { kind: 'bench', width: number, color: string }` を追加する。
2. 同ファイルの `validObjects()` の `switch` に検査を加える。`fields` は共通項目に加えて許可する名前を受け取る。

```ts
case 'bench':
  return fields('width','color') && color(node.color) &&
    Number.isFinite(node.width) && node.width >= 0.6 && node.width <= 4
```

3. [residence/objects.ts](../src/samples/residence/objects.ts) の `populateRoom()` 内、`emit()` の最初の `switch`（`case 'box'` の前） に追加する。ここでは原点が既にベンチの底面中央に移っている。

```ts
case 'bench': {
  local.box([0, 0.38, 0], [node.width, 0.08, 0.45], node.color)
  for (const s of [-1, 1]) {
    local.box([s * (node.width / 2 - 0.1), 0, 0], [0.08, 0.38, 0.4], '#624736')
  }
  return
}
```

登録後に `objects` に追加する1要素の例。

```json
{ "id": "bench-1", "kind": "bench", "width": 1.5, "color": "#356453", "position": [-2, 0, -1] }
```

単体の照明を追加する場合も同じ型・検査・生成の3段階を使う。位置と光量の検査は既存の `pointLight` が参考になる。新しい器具を既存の点・線・スポット光源で表せる場合は、ベイク計算の変更は不要。新しい光の減衰式などを導入する場合は [CPU](../src/lighting/bake.ts) と [GPU](../src/lighting/gpuShader.ts) の計算もそろえる。

<a id="tree"></a>

## 7. JSONからObject Treeを作る仕組み

```text
plan.json → floorPlanToTree() → tree

scene
  ├─ room  hall
  │    └─ lighting  lamp
  └─ room  room-1
       ├─ lighting  lamp
       ├─ table  desk
       │    └─ cup  mug
       └─ chair  seat

compilePlanTree(tree) → Floor → 描画・ベイク・衝突判定
```

[変換処理](../src/samples/floorplan/tree.ts) は値を検査し、部屋の `[X, Z]` を `[X, 0, Z]` に、`objects` を `children` に変換する。`doors` と `windows` は `openings` にまとめ、東西壁のオフセットを内部の +Z 基準に直す。ツリーは編集用のデータで、Three.js のメッシュはまだない。

[組み立て処理](../src/samples/floorplan/compile.ts) はツリーの位置から隣室を見つけ、各室に共有壁の内側半分を作る。ドアの反対側の穴はこの段階で補う。室内ノードは [populateRoom()](../src/samples/residence/objects.ts) が展開する。同じ仕上げの面は室ごとに結合されるため、個々の子ノードと描画メッシュは1対1ではない。

アプリ内で編集する場合は次のように渡せる。例はプロジェクト直下のTSXを想定。

```tsx
import { World, floorPlanToTree } from './src/index'
import plan from './src/samples/floorplan/plan.json'

const tree = floorPlanToTree(plan)
tree.children[1].height = 3.8
tree.position = [10, 0, 0]

export function Example() {
  return <World planTree={tree} />
}
```

`planTree` を渡して `model` を省略すると `floorplan` が選ばれる。Reactで再編集したら、新しいツリーの参照を渡す。例えばJSONデータを更新し、再び `floorPlanToTree()` を呼ぶ。これなら入力検査も通る。

<a id="limits"></a>

## 8. 現在のJSON方式の限界

### JSONで指定できる数値と個数

| 項目 | 現在の制限 |
|---|---|
| 室内ノード | 1室合計64個まで。`group`、セット、子孫を含む。セットから自動生成される個々の部材は数えない |
| 親子の深さ | `objects` 直下を1として8段まで。子への変換は位置の加算のみ |
| 室内ノードの `id` | 室内で一意。半角英数字、`_`、`-` で1〜64文字。別の室とは重複可 |
| 室内ノードの `position` | 各成分 −12〜12 m。親からの相対値を検査した後、生成した面と光源が室内に収まるかも検査する |
| セット | 各室直下の `furniture` と `lighting` がそれぞれ最大1。複数の単体家具や `pointLight` は併用可能 |
| 部屋数 | JSON形式に固定の室数上限はない。`residence` の48室上限は別機能。実用上は下記の計算量とメモリに制約される |

検査の定義は [validObjects()](../src/samples/residence/tree.ts) を参照。室内ノードに未定義のキーを足すとエラーになる。部屋やフロアの未対応項目は無視される場合もあるので、表示に反映されているか確認する。

### 表現と動作の制約

| 作りたいもの | 現状と対処 |
|---|---|
| L字・複数階・曲面 | [複数矩形・複数階と折り返し階段](world.md) に対応。斜め・曲線の壁、任意の吹き抜け、同一階での床の段差には未対応 |
| 開閉する建具・ガラス表現 | 室内ドアと屋外ドアは常に開いた固定開口。可動式の扉はない。窓は透明・不透明とも固定で反射・屈折の計算は行わない。隣室と共有する壁には設置できない |
| 材質や模様の変更 | JSONでは室ごとの壁色や家具色を指定できる。床・天井の仕上げ、壁ごとの色、任意テクスチャ、旧Buildingの材質キーや屋根・外構は未対応 |
| 回転、拡大縮小、外部モデル | 汎用の回転・スケール、GLBの読み込み、球・円柱・三角形などを直接書くJSONノードはない。椅子の向き以外はセットの生成関数や新しいノードで対応する |
| 実時間の照明、移動する影 | 光源はベイク用。隣室の光源はドア越しに自動転送されない。後から置いた通常のThree.jsオブジェクトやアバターには、部屋のライトマップは自動適用されない |
| プレイ中の増築・同期 | [live-floorplan](live-floorplan.md) は定型の廊下と部屋を追加し、変更区画を再ベイクして編集状態を共有する。通常の `floorplan` で `planTree` を差し替える場合は全体を再生成する |
| 自動レイアウト・経路保証 | 部屋の重複と開口の成立、室外へのはみ出しは検査する。未接続室、家具どうしの干渉、家具で塞がれたドア、通れる幅、開始位置の安全までは保証しない。平面図に個々の家具は描かれないため3Dで通り抜けて確認する |

### ベイクとスタンドアロンVRの制約

- [ライトマップ](../src/lighting/atlas.ts) は区画ごとに1枚。通常は30 texels/mで配置し、640角に収まらなければ調整可能な面の密度を下げる。さらに768角・1024角も試し、収まらなければエラー。JSON方式では家具を置く前の建築面が密度調整の対象。大空間や細かな部品の多い室は区画を分ける。
- [GPUベイク](../src/lighting/gpu.ts) は WebGL 2 と端末のフラグメントシェーダーの容量に依存する。遮蔽物数を B、光源サンプル数を L として `2 × max(1,B) + 3 × max(1,L) + 24` が `maxFragmentUniforms` を超えるとCPU方式に切り替わる。`span` を持つ窓・線光源は1本で4サンプル。点・スポット光源は1灯で1サンプル。
- カリングは見えない室の描画を省く。生成済みのメッシュとライトマップは保持し、見えない室も順にベイクする。室数を増やすほど総メモリ、初回生成、全室ベイクの負荷が増える。PCでの表示確認とは別に、対象のQuestで移動中のフレームレートとメモリを確認する。

<a id="check"></a>

## 9. エラーと確認手順

編集中にエラーが出ても、平面図と Object Tree には直前の有効な間取りが残る。グリッドと座標表示も引き続き使える。エラーを直すと表示が自動で更新され、「JSONを保存」と「3Dで歩く」が再び使える。

| エディターやコンソールの表示 | 最初に確認する箇所 |
|---|---|
| `Invalid floor plan: room-1.objects` | IDの重複、必須の色、`kind`、セット名、セット数、余計なキー。要素を1つずつ戻して切り分ける |
| `Overlapping rooms` | 指摘された2室の中心間距離と幅・奥行きの半分の和 |
| `Door has no adjacent room` | 室内ドアなら壁芯・向き・東西壁の `offset` の符号。屋外ドアなら `"exterior": true` の有無 |
| `Exterior door needs exterior wall` | ドアの横幅が隣室と重なる。外壁の空いた部分へ移動するか、室内ドアに変更する |
| `Opening outside wall` / `Overlapping openings` | 両室での左右の余白、天井との隙間、開口間隔、両側に書いたドアの寸法 |
| `Window needs exterior wall` | 窓の向こうに接している別の部屋がないか |
| `Object outside room` / `Light outside room` | 指摘されたIDの親子の位置、壁厚を引いた内寸、天井高、プリセットの必要寸法 |
| `Lightmap atlas overflow` | 1室の面積、部材数。装飾を減らすか室を分ける |
| `GPU bake failed, switching to CPU` | 続く詳細メッセージ。容量不足なら遮蔽物、窓・線光源を減らして再確認する |

確認は次の順に進める。

1. [エディター](http://localhost:5183/editor/floorplan.html) で区画と開口の位置を確認し、「3Dで歩く」でドア両方向、家具周辺、窓の当たり判定を確認する。
2. ファイル反映後に [可視室ログ付き](http://localhost:5183/?model=floorplan&debugRooms=1) と [カリング無効](http://localhost:5183/?model=floorplan&culling=0) を比べる。コンソールで `bake ready` と `overlapping faces` の有無を確認する。
3. [CPU固定](http://localhost:5183/?model=floorplan&bake=cpu) と [GPU優先](http://localhost:5183/?model=floorplan&bake=gpu) の明るさを比較する。[ベイク比較ページ](http://localhost:5183/tests/bake.html?model=floorplan&room=main/1F/room-1) の `room` には室のID全文を指定する。
4. コードを拡張したら `npm run typecheck`、`npm test`、`npm run build` を実行する。[配布版プレビュー](http://localhost:5183/tests/preview.html) で既定のモデルを確認する。サンプルの間取りを差し替えた場合は [floorplan.test.mjs](../tests/floorplan.test.mjs) の室数・入口・窓・開始位置など、サンプル固有の検査も新しい間取りに合わせる。
