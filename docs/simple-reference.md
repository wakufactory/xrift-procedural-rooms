# simple.ts のクラス・型・関数リファレンス

[ソースを読む](../src/samples/simple.ts) · [廊下から歩く](http://localhost:5183/?model=simple) · [01号室](http://localhost:5183/?model=simple&room=1) · [02号室](http://localhost:5183/?model=simple&room=2)

`simple(): Floor` は、廊下と向かい合う2室を毎回同じ配置で生成する。直接インスタンス化するクラスは **`Builder`**。シーンの構成は `SceneTree`、各区画の生成結果は `Room`、建物全体の結果は `Floor` という TypeScript の型で表す。Three.js のグループとメッシュを作るのは [Building.tsx](../src/render/Building.tsx) の役割。

| 目的 | 参照先 |
|---|---|
| 入口の位置や家具の向きを理解する | [1. 座標と配置](#coordinates) |
| 表示面、床の当たり判定、開口付きの壁を作る | [2. Builder](#builder) |
| 家具や照明を変更する | [3. 室内の組み立て](#interior) |
| 座標を変換して区画を配置する | [4. 座標変換関数](#transforms) |
| ベイクとカリングに何を渡すか調べる | [5. データ型](#types) |
| コードを変更した後に確認する | [6. 実行例と検証](#checks) |

<a id="coordinates"></a>
## 1. 座標と配置

長さの単位は m。以下は上から見た配置で、右が +X、下が +Z。Y は床からの高さ。建物座標は `World` の外側の移動と拡大縮小を適用する前の値。

```text
               X = −3.45        0        +3.45
Z = −7.0           ┌───────── 窓 ─────────┐
                   │   room-1  リビング   │   奥は −Z
Z = −0.2           └──────┐       ┌───────┘   01の原点
Z =  0             ┌──────┘       └───────┐
Z =  1.8           │  →      hall-1       │   +X に歩き始める
Z =  3.6           └──────┐       ┌───────┘
Z =  3.8           ┌──────┘       └───────┐   02の原点
                   │   room-2 ダイニング  │   奥は +Z
Z = 10.6           └──────────────────────┘
```

| 座標系 | 原点と並び順 | 例 |
|---|---|---|
| シーンの `position` | 親からの変位 `[X, Y, Z]` | 02の入口は `[0, 0, 3.8]` |
| 区画内の `Builder` | 各区画の原点から `[X, Y, Z]`。軸の向きは建物と同じ | 02の奥壁の室内側はローカル Z=6.8 |
| 室内オブジェクトの `position` | 親から `[右, 上, 奥]`。入口から室内を向いたときの右が正 | `[1, 0.8, 2]` |
| `Interior.point` の引数 | `(右, 奥, 高さ)`。第2引数は奥行き | 上と同じ点を `point(1, 2, 0.8)` で指定 |

**同じ点を左右の部屋に置く場合**、入口に立って右へ1 m、奥へ2 m、高さ0.8 mの点は次のようになる。右と奥の向きは `interior()` が変換する。

| 部屋 | `side` | `point(1, 2, 0.8)` の戻り値 | 入口の位置を足した建物座標 |
|---|---:|---|---|
| 01 | −1 | `[1, 0.8, -2]` | `[1, 0.8, -2.2]` |
| 02 | +1 | `[-1, 0.8, 2]` | `[-1, 0.8, 5.8]` |

このサンプルはルート直下に廊下と2室を置き、開口はどちらも廊下の X=0、床は Y=0 として作る。階や入れ子グループを含む編集は [residence のシーンツリー](room-guide.md#scene) を参照。

<a id="builder"></a>
## 2. Builder クラス

[定義と実装](../src/compile/space.ts) · [開口の分割](../src/compile/walls.ts)

`new Builder()` は空の `space: Space` を作る。以下のメソッドの戻り値はすべて `void` で、同じ `space` にデータを追記する。`simple()` は廊下・各室のほか、入口壁を両区画へ振り分けるための一時的な `door` にもこのクラスを使う。

| メソッド | 表示面 `faces` | 衝突 `colliders` | 遮蔽 `blockers` |
|---|---|---|---|
| `face` | 1枚 | なし | なし |
| `solid` | なし | 既定であり | 既定であり |
| `block` | 既定で6枚 | 既定であり | 既定であり |
| `wall` | 指定した壁面と開口の内側 | 開口を除いた箱 | 開口を除いた箱 |
| `sphere`, `cylinder` | 曲面。円柱は上下の円盤も含む | 明示時のみ外接箱 | 明示時のみ形状を考慮 |
| `disc`, `triangle` | 1枚 | なし | なし |

### face(min, max, normal, color, finish?)

`min` と `max` は直方体の対角の2点。指定した法線側の矩形だけを作る。厚みがない平面では法線軸の最小値と最大値が一致する。色はサンプルでは `#RRGGBB` で指定する。

| `Normal` | −1 / +1 | −2 / +2 | −3 / +3 |
|---|---|---|---|
| 面の向き | −X / +X | −Y / +Y | −Z / +Z |
| 例 | 廊下正面の絵 / 背面の壁 | 天井 / 床 | 01の室内側 / 02の室内側の入口壁 |

正の法線では `max` 側、負では `min` 側に面を置く。`finish` は `plaster`（既定）、`stone`（床材）、`print`（絵）、`unlit`（ベイクを使わない面）。`unlit` の面だけを置いても周囲は照らされない。廊下の天井灯は下面を `face(..., -2, ..., 'unlit')` で描き、別に `Emitter` を登録する。

### solid(min, max, collision = true, shadow = true)

厚みのある箱を登録する。`collision` は歩行を止めるか、`shadow` は直射光と AO の計算で遮蔽するかを制御する。表示用の床を `surfaces()` で作った後、廊下では次の箱を敷居まで延ばす。

```ts
hall.solid([-3.45, -0.2, -0.2], [3.45, 0, 3.8])
```

ガラスのように人だけを止める場合は `solid(min, max, true, false)`、影だけに使う場合は `solid(min, max, false, true)` とする。

### wall(axis, at, start, end, height, sides, color, holes = [])

Y=0 から厚さ0.2 mの壁を作る。壁に穴を開けると表示・衝突・遮蔽のすべてが分割される。

| 引数 | 型 | 意味 |
|---|---|---|
| `axis` | `'x'` または `'z'` | 壁に垂直な軸。入口壁は `'z'`、左右端の壁は `'x'` |
| `at` | `number` | 壁の厚みの中心。表裏は `at ± 0.1` |
| `start, end` | `number` | 壁に沿う最小値と最大値。`axis='z'` なら X の範囲 |
| `height` | `number` | 床からの高さ |
| `sides` | `Normal[]` | 描画する壁面の向き。開口の左右・上と、必要な場合の窓台は自動で追加 |
| `color` | `string` | 壁面と開口内側の色 |
| `holes` | `OpeningSpec[]` | `{ offset, width, height, bottom? }`。offset は壁中央から開口中央までの変位。bottom は床から開口下端までの高さで、既定値は0 |

01号室では入口が Z=−0.2、壁の中心が Z=−0.1。次のコードで中央に幅3.4 m、高さ2.85 mの通路ができる。

```ts
door.wall('z', -0.1, -3.45, 3.45, 3.6, [-3, 3], ivory,
  [{ offset: 0, width: 3.4, height: 2.85 }])
```

**入口の寸法を変えるとき**は、開口幅、敷居の床面、`Portal.min/max` を合わせる。例えば幅を3.0 mにすると、中心が X=0 の敷居とポータルは X=−1.5〜+1.5 になる。開口を広げる場合は番号札と干渉しないかも確認する。

### 家具や器具の生成で使うメソッド

| 呼び出し | 指定方法 |
|---|---|
| `block(min, max, color, options?)` | `solid` と `face` をまとめて呼ぶ。`options` で `sides`、`finish`、`collision`、`shadow` を選ぶ |
| `sphere(center, radius, color, options?)` | 半径は数値または軸ごとの `Vec`。後者は楕円体 |
| `cylinder(base, radius, height, color, options?)` | 底面中央から +Y に伸ばす。`options.top` は上面の半径 |
| `disc(center, radius, normal, color, finish?, count?)` | 中心・半径・法線・仕上げ・円周の分割数を指定 |
| `triangle(origin, p, q, color, finish?)` | 3頂点の順で面の向きが決まる。一直線上の3点はエラー |

<a id="interior"></a>
## 3. 室内の組み立て

### シーン定義とプリセット

[SceneTree](../src/samples/residence/scene.ts) のルートは `{ kind:'scene', id, position, children }`。この例では `children` に廊下と2つの部屋を直接置く。部屋は [RoomTree](../src/samples/residence/tree.ts) に親からの `position` を加えたもの。`wall` が奥壁色、`type` が寸法、`children` が家具・照明などの配列を指定する。

[`presets({ item, lamp, fabric })`](../src/samples/residence/tree.ts) は `lighting`、`furniture` の順で2つの `RoomObject` を返す。例えば次の1行を `room-2` の `children` に指定すると、ダイニングをスポットライト付きの展示室に変更できる。

```ts
children: presets({ item: 'gallery', lamp: 'track', fabric: '#955036' })
```

| 引数 | 選べる値 |
|---|---|
| [`item`](../src/samples/residence/furniture.ts) | `lounge`, `library`, `dining`, `bedroom`, `piano`, `studio`, `stereo`, `gallery`, `garden`, `tea` |
| [`lamp`](../src/samples/residence/lighting.ts) | `daylight`, `pendant`, `track`, `sunset`, `split`, `canopy`, `sconces`, `parallel`, `cascade`, `border` |
| `fabric` | 家具セットに渡す布などの基調色。セットによっては使用しない |

[`sizes`](../src/samples/residence/plan.ts) は寸法名から `{depth, height}` を引く表。両室の `standard` は奥行き6.8 m、天井高3.6 m。ほかに `compact`、`long`、`tall`、`atrium` がある。`simple()` の入口壁の高さは廊下の3.6 mに固定されている。高さの異なる部屋を作る場合は [residence の壁の分割処理](../src/samples/residence/layout.ts) も参照。

### 区画を作る関数

| 関数・定数 | 結果と役割 |
|---|---|
| [`section(z0, z1, height)`](../src/samples/simple.ts) | このファイル内の補助関数。床・天井の面、天井の箱、左右の壁を入れた `Builder` を返す。床の箱は呼び出し側で追加する |
| [`surfaces(b, left, right, z0, z1, height)`](../src/samples/residence/interior.ts) | `b` に上向きの石床と下向きの天井を1枚ずつ追加する。衝突と遮蔽は追加しない |
| [`numberPlate(hall, x, side, number, color)`](../src/samples/residence/interior.ts) | 廊下に色板と `Sign` を追加する。x は入口中央。文字を色板からさらに5 mm手前に置く |
| [`hallHeight` と `ivory`](../src/samples/residence/interior.ts) | 廊下の天井高3.6 mと、壁や天井の色 `#f3eee3` |
| [`interior(b, center, entry, side, depth, height, baseY = 0)`](../src/samples/residence/interior.ts) | 座標変換と箱の配置をまとめた `Interior` を返す。center は入口中央の X、entry は Z。室内ローカルで作るので両方0を渡す |
| [`buildObjects(room, tree, design?)`](../src/samples/residence/objects.ts) | `Interior` と `RoomTree` を受け取り、奥壁、器具、家具、光源を `room.b.space` に追加する。戻り値は `void`。第3引数を省くと配置のずれや左右反転は加えない |

`Interior.point(x, d, y)` は `[center - side*x, baseY + y, entry + side*d]` を返す。`Interior.box(x, d, y, w, dSize, h, color, options?)` は底面中央をその点に合わせて、幅・奥行き・高さを指定した箱を作る。

`buildObjects()` は直下に `lighting` の `daylight` があれば窓付きの奥壁を生成する。その後 [visitObjects()](../src/compile/objectTree.ts) が室内の親子の位置を合成する。自作の家具や点光源を追加する例は [オブジェクトツリーの編集](room-guide.md#tree) を参照。

<a id="transforms"></a>
## 4. 座標変換関数

[compile/scene.ts](../src/compile/scene.ts) の関数は平行移動を扱う。ここでいう「建物座標」はシーンの各親の位置を足した座標で、描画用の親 `World` に指定した位置・倍率は含めない。

| 関数 | 戻り値 | 動作 |
|---|---|---|
| `scenePositions(scene)` | `Map<string, Vec>` | ルートとグループの位置を足し、廊下・部屋・階段の原点をIDごとに返す。室内の家具や照明には降りない |
| `subtract(a, b)` | `Vec` | 成分ごとに `a - b` を返す |
| `shiftBox(box, offset)` | 入力と同じ型 | `min` と `max` に変位を加えたコピーを返す。矩形の法線やポータルの接続情報は保持する |
| `shiftLight(light, offset)` | `Emitter` | `position` と、指定されていれば `target` も移動する。光量と `span` は保つ |
| `placeRoom(local, position, old?)` | `Room` | 建物座標の `bounds` と、元の区画への `local` 参照を返す。建物座標の `space` は最初の参照時に変換する。前回とローカル区画の参照と位置が同じなら `old` を再利用できる |

**移動方向は「変換元の原点 − 変換先の原点」** で求める。02号室では次の2通りになる。

| 移すもの | 変位 | 計算例 |
|---|---|---|
| 02の代表光を廊下へ | `entry = position - origin` | 室内 Z=3.34 に +3.8 を足して廊下 Z=7.14 |
| 廊下の線光源を02へ | `inverse = origin - position` | 廊下 Z=1.8 に −3.8 を足して室内 Z=−2.0 |

`shiftBox()` が動かすのは境界の2点だけ。球の中心、円柱の底面中心、円盤や三角形の原点を含む区画全体には `shiftSpace()` を使う。`simple()` では `placeRoom()` がこの変換を受け持つ。

<a id="types"></a>
## 5. データ型

### Space と Emitter

[space.ts](../src/compile/space.ts) の `Vec` は数値3つのタプル。`Box` は各軸の最小・最大を表す `{min: Vec, max: Vec}`。各 `Builder` の `space` に次のデータが入る。

| `Space` のフィールド | 型 | 使用先 |
|---|---|---|
| `faces` | `Face[]` | 表示面の形状、色、仕上げ。矩形は `normal`、曲面などは `surface` で形を指定 |
| `colliders` | `Box[]` | 移動を止める箱。建物座標に変換して `Floor.colliders` へ集める |
| `blockers` | `Blocker[]` | 影と AO の遮蔽物。箱のほか球・楕円体・円柱なども扱う |
| `lights` | `Emitter[]` | この区画に焼き込む光源。隣室から受け取る光も含む |
| `sun?` | `{direction: Vec, power: Vec}` | 任意の平行光。01の窓から差す日光に使用 |
| `signs` | `Sign[]` | 番号札などの文字、位置、向き、サイズ、色。[Signs.tsx](../src/render/Signs.tsx) で表示 |

`Emitter` はベイク用の光源データ。天井灯や窓の形状は別途 `faces` に登録する。

| フィールド | 使い方 |
|---|---|
| `kind` | `point` は点光源、`spot` はスポット、`strip` は下向きの線光源、`window` は窓光 |
| `position: Vec` | 光源の中心。対象区画のローカル座標を使う |
| `power: Vec` | RGBごとの光量。廊下の `[6, 6, 6]` は3色を同じ強さにする |
| `span?: Vec` | 発光範囲の端から端までのベクトル。[samples()](../src/lighting/bake.ts) は指定時に光量を4点に分配し、省略時は1点で計算する |
| `target?: Vec`, `spread?: number` | スポットの照射先と円錐の半角。角度の単位はラジアン |

廊下には各室の `lights[0]` を `span` なしで渡す。逆方向には廊下灯の `span` を保持する。これで各室のライトマップを独立して生成しながら、入口から届く光を近似できる。

### Floor、Room、Portal

[rooms.ts](../src/compile/rooms.ts) の `Floor` は、描画、ベイク、物理、可視判定が参照する生成結果。

| フィールド | 内容 |
|---|---|
| `Floor.scene` | 配置ツリー。型では省略可能だが `simple()` は必ず設定する |
| `Floor.rooms` | 廊下、01、02の順で並ぶ3区画。[spawnPose()](../src/runtime/spawn.ts) は通常、先頭区画の端から1 mの位置を選ぶ |
| `Floor.portals` | 廊下から各室へ通じる開口2枚。[可視判定](../src/runtime/visibility.ts) は両方向にたどる |
| `Floor.colliders` | 建物内の全区画の箱。[World.tsx](../src/World.tsx) が Rapier の固定剛体に登録する |
| `Floor.ramps?` | 階段用の傾斜した箱。このサンプルでは省略 |

配置後の `Room` は `id`、原点 `position`、建物座標の範囲 `bounds` を持つ。描画・ベイクには `room.local.space`、建物全体の図面や面の重複検査には `room.space` を使う。`room.local.stoneOrigin` は [床材のUV](../src/render/geometry.ts) の基準位置で、敷居をまたいで目地をそろえる。

**入口壁を共有する規則**

- 表示面は室内を向く面だけを部屋へ渡し、廊下側と開口の内側は廊下に残す。同じ面の二重描画を防ぐ。
- 衝突の箱は廊下にだけ登録する。遮蔽の箱は廊下と部屋の両方で必要なので、部屋の分を `inverse` で変換する。
- `Portal` は可視判定用の矩形で、`from` と `to` が区画ID、`axis` が垂直軸の添字（0 は X、2 は Z）、`sign` が進行方向の符号。02の `min` は `[-1.7, 0, 3.8]`、`max` は `[1.7, 2.85, 3.8]`。実際に通り抜ける穴は `wall()` の `holes` で開ける。

<a id="checks"></a>
## 6. 実行例と検証

プロジェクト直下から次のコマンドを実行すると、ブラウザを開かずに実際の配置と開口を確認できる。各区画の `position` と、ローカルの最初の光源の種類を表示する。

```sh
node --input-type=module <<'JS'
import { simple } from './src/samples/simple.ts'

const floor = simple()
for (const room of floor.rooms) {
  console.log(room.id, room.position, room.local.space.lights[0].kind)
}
for (const p of floor.portals) {
  console.log(p.from, p.to, p.min, p.max)
}
JS
```

```text
hall-1 [ 0, 0, 0 ] strip
room-1 [ 0, 0, -0.2 ] window
room-2 [ 0, 0, 3.8 ] point
hall-1 room-1 [ -1.7, 0, -0.2 ] [ 1.7, 2.85, -0.2 ]
hall-1 room-2 [ -1.7, 0, 3.8 ] [ 1.7, 2.85, 3.8 ]
```

- `node --test tests/simple.test.mjs` で [入口の通行、床の連続性、可視判定、アトラスの収まり](../tests/simple.test.mjs) を確認する。
- `npm run dev` で開発サーバーを起動し、[表示対象のログ](http://localhost:5183/?model=simple&debugRooms=1) または [01号室のGPU・CPUベイク比較](http://localhost:5183/tests/bake.html?model=simple&room=room-1) を開く。ポートが異なる場合は起動時の表示に合わせる。
