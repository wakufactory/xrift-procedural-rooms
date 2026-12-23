# Builder リファレンス

[定義と実装](../src/compile/space.ts) · [開口の分割](../src/compile/walls.ts)

`new Builder()` は空の `space: Space` を作る。各メソッドは同じ `space` にデータを追記する。[フロアプランの変換処理](../src/samples/floorplan/compile.ts) では部屋ごとに1つ作る。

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

正の法線では `max` 側、負では `min` 側に面を置く。`finish` は `plaster`（既定）、`stone`（床材）、`print`（絵）、`unlit`（ベイクを使わない面）、`glass`（両面が透けるベイク対象外の面）。`unlit` の面だけを置いても周囲は照らされない。廊下の天井灯は下面を `face(..., -2, ..., 'unlit')` で描き、別に `Emitter` を登録する。

### solid(min, max, collision = true, shadow = true)

厚みのある箱を登録する。`collision` は歩行を止めるか、`shadow` は直射光と AO の計算で遮蔽するかを制御する。表示用の床を `surfaces()` で作った後、廊下では次の箱を敷居まで延ばす。

```ts
hall.solid([-3.45, -0.2, -0.2], [3.45, 0, 3.8])
```

ガラスのように人だけを止める場合は `solid(min, max, true, false)`、影だけに使う場合は `solid(min, max, false, true)` とする。

### wall(axis, at, start, end, height, sides, color, holes = [], thickness = 0.2)

Y=0 から既定の厚さ0.2 mの壁を作る。壁に穴を開けると表示・衝突・遮蔽のすべてが分割される。

| 引数 | 型 | 意味 |
|---|---|---|
| `axis` | `'x'` または `'z'` | 壁に垂直な軸。入口壁は `'z'`、左右端の壁は `'x'` |
| `at` | `number` | 壁の厚みの中心。表裏は `at ± thickness / 2` |
| `start, end` | `number` | 壁に沿う最小値と最大値。`axis='z'` なら X の範囲 |
| `height` | `number` | 床からの高さ |
| `sides` | `Normal[]` | 描画する壁面の向き。開口の左右・上と、必要な場合の窓台は自動で追加 |
| `color` | `string` | 壁面と開口内側の色 |
| `holes` | `OpeningSpec[]` | `{ offset, width, height, bottom? }`。offset は壁中央から開口中央までの変位。bottom は床から開口下端までの高さで、既定値は0 |

例として、中央に幅3.4 m、高さ2.85 mの通路を作る。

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
### Space と Emitter

[space.ts](../src/compile/space.ts) の `Vec` は数値3つのタプル。`Box` は各軸の最小・最大を表す `{min: Vec, max: Vec}`。各 `Builder` の `space` に次のデータが入る。

| `Space` のフィールド | 型 | 使用先 |
|---|---|---|
| `faces` | `Face[]` | 表示面の形状、色、仕上げ。矩形は `normal`、曲面などは `surface` で形を指定 |
| `colliders` | `Box[]` | 移動を止める箱。建物座標に変換して `Floor.colliders` へ集める |
| `blockers` | `Blocker[]` | 影と AO の遮蔽物。箱のほか球・楕円体・円柱なども扱う |
| `lights` | `Emitter[]` | この区画に焼き込む光源。隣室から受け取る光も含む |
| `sun?` | `{direction: Vec, power: Vec}` | 任意の平行光。residence の窓から差す日光に使用 |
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
