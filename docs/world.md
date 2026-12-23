# 複数の建物と階を配置する

[間取りエディター](http://localhost:5183/editor/floorplan.html) ｜ [階段の前から歩く](http://localhost:5183/?model=floorplan&stairs=1) ｜ [部屋・家具・照明の指定](floorplan.md)

標準の [world.json](../src/samples/floorplan/world.json) は本棟と別棟を共通の地面に置く。廊下の西端にある折り返し階段で2階へ、南の緑の開口から屋外へ出られる。別棟は本棟の東側にあり、入口は西を向いている。

```text
World  courtyard
├─ Building  main                         house.json
│  ├─ Floor  1F   Y=0                     plan.json
│  │  ├─ Room  hall
│  │  └─ Room  room-1 / room-2 / room-3
│  ├─ Floor  2F   Y=3.55                  upper.json
│  │  └─ Room  loft（矩形2つ、ライトマップ1枚）
│  │     └─ 家具・照明などの Object
│  └─ Stairs  stairs-1（1F と 2F を接続）
└─ Building  annex   [32,0,4]   270°
   └─ Floor  1F   Y=0                     plan.json
```

## 建物を追加する

次の例をエディターの左欄へ貼り付けると、本棟をもう一棟、反対向きに配置できる。上部のメニューで全棟の地上階または各棟の階を選ぶ。「3Dで歩く」はワールド全体を開く。

```json
{
  "ground": { "size": [120, 80] },
  "buildings": [
    { "id": "a", "position": [0, 0, 0], "plan": "house.json" },
    { "id": "b", "position": [32, 0, 0], "rotation": 180, "plan": "house.json" }
  ]
}
```

- 建物の位置はワールド原点からの `[X,Y,Z]`（m）。Y は 0。回転はローカル原点を軸に90度刻みで、90度なら +X は −Z に向く。建物どうしは平面上で重ねられない。屋外を歩く余白を取る。
- `ground.size` は原点を中心とする幅と奥行き（m）。建物の周囲に1 m以上の余白を取る。省略時は全棟を囲む舗装と芝生を生成する。室内の床と地面を重ねず、外周に生け垣と当たり判定を置く。
- 同じ親の中で ID を一意にする。区切り文字の `/` は使えない。生成後の室名は `main/1F/room-1`、階段は `main/stairs-1`。同じ間取りを参照しても、ツリーとベイクは各配置で独立する。
- 既定の開始位置は先頭の建物・先頭の階・先頭の部屋の西端付近。部屋のローカル +X を向く。廊下を先頭にし、家具と干渉しない位置を確保する。

## 階を重ねる

[house.json](../src/samples/floorplan/house.json) が建物単位の設計図。建物の `plan` を省略し、同じ内容の `floors` と `stairs` をその建物へ直接書くこともできる。

```json
{
  "floors": [
    { "id": "1F", "position": [0,0,0], "plan": "plan.json" },
    { "id": "2F", "position": [0,3.55,0], "plan": "upper.json" }
  ],
  "stairs": [
    { "id": "stairs-1", "from": "1F", "to": "2F", "side": "east",
      "position": [-9.6,0,1.8], "size": [7.2,3.6] }
  ]
}
```

各階の `position` は建物原点からの変位（m）。Y が床の高さで、階の並び順からは計算しない。上の階の床は、重なる下の部屋の天井高に上下のスラブ厚の大きい方を足した高さ以上にする。例では 3.4 + 0.15 = 3.55 m。下階の高い部屋には上階を重ねず、その部分の屋根を残している。階の `plan` にはファイル名または [間取りJSON](floorplan.md) を直接指定する。間取り内の `unit` は建物・階・階段の位置には影響しない。

### 折り返し階段

階段室は建物に属する独立区画で、上下の部屋と別にベイクする。`position` は建物座標で下階の床中央、`size` は X・Z 方向の壁芯間寸法。`side` は階段室から両階の接続先を見る方向。例の東壁は X = −9.6 + 7.2 / 2 = −6 で、廊下とロフトの西壁に一致する。両階のドアは自動生成するため、部屋の `doors` に重ねて書かない。

- 接続する両階の同じ側に、入口が左右にずれて並ぶ。上り口と下り口の前は家具を空ける。
- 階高は2.45 m以上。内法の長辺から踊り場などの2.5 mを引いた長さを階高以上にし、短辺は中央の仕切り0.16 mと通路2本分（各1.15 m以上）を確保する。
- 3階以上は次の階段室を別の空き位置へ置く。同じ位置に上下2つの階段室を重ねる構成、床に穴を開ける階段、任意の曲線階段には未対応。

## L字の部屋

[upper.json](../src/samples/floorplan/upper.json) のロフトでは、1室の `size` の代わりに `areas` を指定する。

```json
{
  "id": "loft", "position": [-3,0],
  "areas": [
    { "position": [3,1.8], "size": [12,3.6] },
    { "position": [0,-3], "size": [6,6] }
  ],
  "windows": [{ "area": 1, "side": "north", "width": 4, "height": 1.8, "bottom": 0.8 }]
}
```

部屋の `position` が階内での原点。各矩形の中心と家具・照明はこの同じ原点から指定する。矩形は重ねず、辺で接続する。共有辺には壁もドアも設けない。ドア・窓の `area` は基準にする矩形の番号（0始まり、既定0）。その辺の中央から `offset` を測る。欠けた部分は在室判定に含めない。

床と天井には複数の面を使う。照明・遮蔽物・AOは全矩形で共通で、境界をまたぐ机にも両側の光が届く。面ごとのUV分割やサンプリングによる微細な差は残り得る。大きな部屋はベイク解像度とGPUの上限に注意する。

## 編集したJSONを使う

[登録表](../src/samples/floorplan/sample.ts) でファイル名と読み込んだJSONを対応させる。ファイル名はビルドに含める参照キーで、実行中のネットワーク取得は行わない。エディターでは初期データの `plans` に設計図を展開している。ここで同じ名前を定義すると登録表より優先される。「JSONを保存」で得たワールド全体を `src/samples/floorplan/world.json` に反映できる。分割管理を続ける場合は `plans` の各内容を対応するファイルに戻し、ワールド側の `plans` は省く。

従来どおり `rooms` を持つ単独の間取りをエディターに貼り付けることもできる。その場合は1棟1階として扱い、室名に階層を付けない。

```tsx
import { World, worldToTree } from './src/index.tsx'
import data from './src/samples/floorplan/world.json'
import { files } from './src/samples/floorplan/sample.ts'

const tree = worldToTree(data, files)
tree.children[1].position[0] += 4
export function Example() {
  return <World planTree={tree} />
}
```

[worldToTree](../src/samples/floorplan/world.ts) で参照を展開し、[compileWorldTree](../src/samples/floorplan/compile.ts) で描画ツリー、区画、開口と物理形状に変換する。既存APIの戻り型 `Floor` は全棟を含むコンパイル結果で、各階のノードは `FloorTree`。変更時は React に新しいツリー参照を渡す。フロアプランの再コンパイルはワールド全体が対象。歩行中の差分更新とインスタンス内共有は [live-floorplan](live-floorplan.md) と [residence](room-guide.md#live) が対応する。
