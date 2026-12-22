# Light Studies — XRiftの室内照明テスト

現在の [設定](src/config.ts) は **`floorplan`**。[plan.json](src/samples/floorplan/plan.json) に座標と寸法を書き、廊下と3室を生成する。[間取りエディター](http://localhost:5183/editor/floorplan.html) で編集し、[3Dで歩く](http://localhost:5183/?model=floorplan)。

[フロアプランJSON制作ガイド](docs/floorplan.md) ｜ [家具と照明の一覧](docs/floorplan.md#presets) ｜ [単体配置](docs/floorplan.md#objects) ｜ [自作と登録](docs/floorplan.md#compose) ｜ [JSON方式の制約](docs/floorplan.md#limits)

[ランダム生成版 `residence`](http://localhost:5183/?model=residence) は2階建てで、1階が01〜12号室、2階が13〜24号室。1階の廊下を奥まで進み、09号室の先で「↑ 2F」の左側から階段を上り、踊り場で右に折り返す。奥行き、天井高、調度、照明はシードで決まり、壁、床、家具、照明器具、模様、ライトマップを端末上で生成する。[短い廊下と2室のサンプル](http://localhost:5183/?model=simple)は `simple`、固定6室は `gallery` で開ける。

## 開発ドキュメント

- [フロアプランJSON制作ガイド](docs/floorplan.md)　貼り付けて動かせる間取りと、家具・照明を自作するコード例を収録。
- [simple.ts のクラス・型・関数リファレンス](docs/simple-reference.md)　廊下と2室の例で、`Builder` の使い方、入口の座標変換、描画・物理・ベイク用データを確認する。
- [シーンツリーの編集](docs/room-guide.md#scene)　階・廊下・階段・部屋を親の座標系で配置し、グループごと移動する。
- [オブジェクトツリーの編集](docs/room-guide.md#tree)　部屋を取得し、机・カップ・ライトなどを親子で配置して更新する。
- [residence と独自モデルの制作ガイド](docs/room-guide.md)　家具と照明の変更、ランダム候補の追加、前室付き展示室の作成、歩行・ベイクの検証をコード例で説明する。
- [内部処理ドキュメント](docs/internals.md)　シードから間取りを決め、衝突形状とメッシュを生成し、見える区画を判定してGPU・CPUで焼き込むまでを追う。

## 起動

Node.js 22.18以上を推奨。初回はこのディレクトリで `npm ci` を実行する。

- `npm run dev` で開発サーバーを起動する。画面クリック後、WASDで移動、マウスで視点変更、Escで解除。同梱のJSONでは廊下の西端から東を向いて開始する。左に room-1 と room-2、正面に room-3 がある。
- `npm run dev:vr` でLAN向けHTTPSサーバーを起動する。ヘッドセットで表示されたNetwork URLを開き、Enter VRを選ぶ。開発用証明書を使用する。
- `npm test` で歩行経路、開口と両眼の可視判定、ベイクの優先順位、遮蔽、UV、面の向き、AO、各光源のテストを実行する。
- `npm run typecheck` と `npm run build` で型と配布物を確認する。ビルド後、開発サーバーの `/tests/preview.html` で配布用の `dist/remoteEntry.js` を読み込んで動作確認できる。

<a id="publish"></a>

## XRiftで公開するモデルの設定

[src/config.ts](src/config.ts) の `worldConfig.model` に[モデル一覧](#部屋の表示と先行ベイク)の名前を指定する。[plan.json](src/samples/floorplan/plan.json) の間取りを使う現在の設定は次のとおり。

```ts
export const worldConfig = {
  model: 'floorplan',
  bakeMode: 'gpu',
  culling: true,
} satisfies { model: Model, bakeMode: BakeMode, culling: boolean }
```

`npm run build` 後に[配布版プレビュー](http://localhost:5183/tests/preview.html)で確認できる。公開済みワールドへの反映には再アップロードが必要。公開版は URL の `?model=` を読まない。

開発版も同じ既定値を使う。開発中だけ `?model=simple&bake=cpu&culling=0` のように上書きできる。ベイクは `gpu` または `cpu`、カリングは `1` で有効、`0` で無効。React から渡す明示的なプロパティも設定より優先される。`planTree` を渡して `model` を省略したときは `floorplan` を使う。

## 歩行中に部屋を追加・変更する（residence）

[2室から試す](http://localhost:5183/?model=residence&edit=1&rooms=2&seed=42&debugRooms=1) ｜ [24室から増築する](http://localhost:5183/?model=residence&edit=1&seed=42&room=24&debugRooms=1)

廊下で入口右側の番号札に近づくと、照明・家具・広さの変更と、次の1室を追加するボタンが現れる。追加先は部屋番号順で、13・25・37室目で新しい階と階段ができる。最大4階48室。変更は[操作ガイドとAPI](docs/room-guide.md#live)、差分ベイクは[内部処理](docs/internals.md#live)を参照。通常の起動では操作ボタンを表示しない。

## モデルとシードの切り替え

`residence` などのランダム生成モデルでは、開発版を再読み込みすると新しい組み合わせになる。開発者コンソールの `[Light Studies] model residence seed` に続く整数を指定すると、その配置を再現できる。XRift配布版では入室先の `/instance/:instanceId` から各端末が同じ32ビットシードを計算する。同じインスタンスに再入室すると、同じ生成コードで同じ初期配置になる。明示した `seed` は優先し、固定の `floorplan`、`simple`、`gallery` はシードの影響を受けない。

- [モデルの登録](src/samples/models.ts) で `residence`、[JSONの間取り](src/samples/floorplan/plan.json) を使う `floorplan`、平屋の `flat`、固定寸法の `standard`、固定2室の [simple](src/samples/simple.ts)、固定6室の [gallery](src/samples/gallery.ts) を選べる。いずれも同じ `Floor` を返し、描画・ベイク・コライダーの実装を共有する。
- [間取り](src/samples/residence/layout.ts) は6室単位で組み立てる。01〜06、07〜12、13〜18、19〜24の4区画。各階に廊下が2区画あり、[階段室](src/samples/residence/stairs.ts) でつながる。階高は8.4 mで、高さ8 mの吹き抜け室を上下に置ける。
- [組み合わせ](src/samples/residence/plan.ts) は10種類ずつをシャッフルし、各種類を2〜3回使う。24室で同じ調度と照明の組み合わせは重複しない。家具は左右反転と位置の微調整を行い、壁と布の色も変える。
- [調度](src/samples/residence/furniture.ts) は居間、書斎、ダイニング、寝室、ピアノ、仕事机、オーディオ、展示、室内庭園、茶室の10セット。
- [照明](src/samples/residence/lighting.ts) は窓からの直射光、ペンダント、スポット、夕色の光壁、赤青の2灯、格子付き天井灯、壁付け灯、平行な線状灯、段違いの多灯、天井周囲のライン照明の10セット。
- [室内の座標](src/samples/residence/interior.ts) は床中央を原点に `[X, Y, Z]`（m）。平面図の右が +X、上空が +Y、平面図の下が +Z。子の位置は親からの相対値。間取りJSONの部屋自体は平面の `[X, Z]` で指定する。
- 2階建てでは廊下と階段室を含む29枚のライトマップを保持する。床と家具の矩形は30 texels/mを維持する。大きな部屋で640角に収まらない場合は壁と天井だけ密度を段階的に下げる。曲面と三角形の解像度は形状に合わせて調整する。実機のFPSや総メモリ使用量は未計測。

## 家具のプリミティブと結合

[Builder](src/compile/space.ts) と家具・照明の生成関数は共通の `[X, Y, Z]` 順。箱の例は `box([0, 0, -1], [2, 0.8, 1], color)`。底面中央を床中央の北1 mに置き、寸法は幅、高さ、奥行きの順にmで指定する。

| Builderメソッド | 指定方法 |
|---|---|
| `sphere(center, radius, color, options)` | 半径は数値または楕円体の3軸の半径 `[rx, ry, rz]` |
| `cylinder(base, radius, height, color, options)` | 底面中心から上方向。上面半径は `options.top` で変更できる |
| `disc(center, radius, normal, color)` | 片面の円盤。法線はX、Y、Z軸ごとに±1、±2、±3 |
| `triangle(a, b, c, color)` | 任意の3点を表から見て反時計回りに指定 |

- [形状生成](src/compile/surfaces.ts) は曲面の周を半径に応じて8〜20分割する。[メッシュ結合](src/render/geometry.ts) で各形状を部屋の仕上げ別バッファに直接書き込む。球と円柱は継ぎ目の両端に同じ照明を焼く。
- 球と円柱は `{ shadow: true }` で影とAOの遮蔽物、`{ collision: true }` で外接箱のコライダーを追加する。両方とも既定は無効。円盤と三角形は受光面として使う。細かい装飾には通常コライダーを付けない。
- [番号札と階段の案内](src/render/Signs.tsx)は、廊下ごとに `@react-three/drei` の `<Text>` で表示する。フォントは [Inter SemiBold](public/fonts/Inter-LICENSE.txt) を同梱。以下の結合メッシュの集計から文字を除く。2階建てでは別に番号24個と階段案内2個を生成する。
- シード42の2階建ては全29区画、59,256三角形、結合後89メッシュ、ライトマップのRGBA8画素は40.8125 MiB。平屋の固定寸法版と可変寸法版はともに58,940三角形で、それぞれ38.125 MiBと39.25 MiB。平屋2種の仕上げ別メッシュは各86個。実際に描画する区画は視点で変わる。

## ランダムな部屋の寸法

[ランダム生成版の平面図](tests/plan.html) で部屋番号を調べ、[3号室の例](http://localhost:5183/?model=residence&seed=42&room=3) のように `model=residence` とシード、部屋番号を指定する。シード42では02が小部屋、03が吹き抜け。全室の内幅は6.9 m。廊下の天井高は3.6 m。

| タイプ | 奥行き | 天井高 | 室数 |
|---|---:|---:|---:|
| 小部屋 | 4.5 m | 2.6 m | 4 |
| 標準 | 6.8 m | 3.6 m | 8 |
| 奥長 | 10 m | 3.2 m | 6 |
| 高天井 | 8 m | 5.5 m | 4 |
| 吹き抜け | 12 m | 8 m | 2 |

家具の大きさは固定し、奥行きに合わせて配置する。小部屋は居間、ダイニング、寝室、仕事机、オーディオから選び、入口の手前側に1.2 m以上の空きを取る。開口高は小部屋が2.3 m、他は2.85 m。各室の天井高と奥行きに合わせて照明の位置や光量を調整する。

## 部屋の表示と先行ベイク

開発サーバーでは以下の設定を組み合わせられる。たとえば `/?model=residence&room=5&debugRooms=1` は5室目の前から開始し、描画対象をコンソールに表示する。

| URLの指定 | 動作 | 配布版のWorldプロパティ |
|---|---|---|
| [`?model=floorplan`](http://localhost:5183/?model=floorplan) | JSONから作る廊下と3室 | `model="floorplan"` |
| [`?model=simple`](http://localhost:5183/?model=simple) | 長さ6.9 mの廊下と向かい合うリビング・ダイニング | `model="simple"` |
| `?model=residence` | ランダム生成の2階建て24室版 | `model="residence"` |
| [`?stairs=1`](http://localhost:5183/?stairs=1) | 1階の上り口前から開始。増築時は2、3も選べる。部屋番号の指定が優先 | `startStair={1}` |
| `?model=flat` | 可変寸法・平屋24室版 | `model="flat"` |
| `?edit=1` | 可変寸法版で入口の操作ボタンを有効にする | `editable={true}` |
| `?rooms=2` | 可変寸法版の初期室数を1〜48室で指定。既定は24 | `initialRooms={2}` |
| `?model=standard` | 全室が奥行き6.8 m、天井高3.6 mの平屋 | `model="standard"` |
| `?model=gallery` | 固定6室版 | `model="gallery"` |
| `?seed=42` | 24室の寸法、調度、照明、配色を固定 | `seed={42}` |
| `?room=1` 〜 `?room=24` | 指定した部屋の入口を向いて開始。未指定なら廊下の端から奥を向く | `startRoom={1}` |
| `?debugRooms=1` | 描画対象が変わるたびに `[Light Studies] visible` と区画名を記録 | `debugRooms={true}` |
| `?culling=0` | 比較用に全区画を表示。Three.jsの通常の視錐台判定は有効 | `culling={false}` |

- [可視判定](src/runtime/visibility.ts) は現在地から見える入口をたどり、その開口を通して見える範囲だけで次の入口を判定する。室内の柱や家具による遮蔽は判定しない。VRでは左右どちらかの目に見えれば描画する。入口の前後12cmは両区画を、視点が建物の外に出た場合は全区画を表示する。
- [ベイクの順番](src/runtime/schedule.ts) は現在の区画、見える区画、その他の順。同順位なら中心が近い区画を優先する。毎フレーム最大1区画の処理を進め、移動すると優先順位を更新する。非表示でも精細ベイクを進め、完成したライトマップを保持する。全区画のコライダーは常に有効。

## GPUとCPUの比較

- 開発サーバーの `/` と `/?bake=gpu` はGPU優先、`/?bake=cpu` はCPU固定。配布版の既定もGPU優先で、呼び出し側から `<World bakeMode="cpu" />` を指定できる。
- 開発者コンソールの `[Light Studies] bake ready` に区画名、テクスチャの一辺、実際の処理方式と、ベイク開始から精細ライトマップを適用するまでの経過時間（ms）を出力する。フレーム待ちや他の区画を優先した中断時間を含む。GPU版は完了フェンスの確認まで、CPU版はデータを描画側に渡すまで。起動全体の時間やGPU単体の実行時間とは異なる。
- 開発サーバーの [比較ページ](tests/bake.html) は既定で設定中のモデルを使う。ランダム生成版の既定シードは42。`?seed=123` や `?model=gallery` も指定できる。上部のリンクで選んだ1区画を両方式で計算し、アトラスの有効部分と余白のRGB値を比較する。このページだけがGPU結果を読み戻す。CPUを連続実行するため、ワールド内での分割処理とは時間が異なる。RGB平均絶対差が0.1未満、かついずれかのチャンネルの差が2を超える画素の割合が0.1%未満ならPASS（8 bit値）。光線が遮蔽物の端をかすめる位置などで浮動小数点の精度差が出る場合がある。
- [GPUベイク](src/lighting/gpu.ts) はWebGL 2で1フレームにつき通常64行、XR時16行を [シェーダー](src/lighting/gpuShader.ts) で描く。ベイク中は均一な仮照明で歩ける。完了したレンダーターゲットをそのままライトマップとして使う。光源・遮蔽物の数が端末のuniform上限を超える場合やシェーダーの失敗時はCPUに切り替える。コンテキスト復元時は再ベイクする。

## 固定6室版の見どころと調整箇所

| 場所 | 観察するもの |
|---|---|
| 1室目（左手前） | 西側の窓からの直射日光、青みのある窓光、窓枠と台座の影 |
| 2室目 | ペンダントの暖色光、版画に当たるスポット2灯、柱と積み木の影 |
| 3室目 | 天井の線状光と高さの異なる翡翠色の柱 |
| 4室目（1室目の向かい） | 奥から照らした黄土色の門 |
| 5室目 | 赤と青の点光源が作る色付きの影 |
| 6室目 | 木のルーバーが床に落とす縞模様 |
| 廊下 | 天井の線状照明5本、部屋の出入りによる表示の切り替わり |

- [間取りと光源](src/samples/gallery.ts) の単位はm。色別の光量は `power`、スポットの半角は `spread`（ラジアン）、線状光源の長さと方向は `span` で設定する。区画間の光は各室の主光源1つと近くの廊下灯で近似する。
- [構造の生成](src/compile/space.ts) は表示面、遮蔽物、衝突形状を分ける。開口の矩形分割は既存の xrift-building から移植。静的な建物と家具は計483矩形、966三角形。区画ごとに仕上げ別に統合し、全区画で23メッシュ。固定コライダーは76個。
- [ライトマップ](src/lighting/atlas.ts) は各室の床、壁、天井、展示物の面を1枚にまとめる。30 texels/m（約3.3cm/画素）を維持し、各室512×512、廊下640×640の計7枚を使用する。RGBA8の画素データは合計約7.56 MiB。AOは半径0.7mで最終16方向。直射日光は画素内4点。間接光は一定の環境光で近似し、動くアバターの影は焼き込まない。
- [CPUベイク](src/lighting/bake.ts) は簡易表示と精細表示の2段階。[描画側](src/render/Building.tsx) で1フレームにつきXR時0.65ms、通常時3msを目安に分割して計算する。GPU転送は別。6室版はQuestで動作確認済み。
