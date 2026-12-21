# JSONで間取りを描く

[間取りエディター](http://localhost:5183/tests/floorplan.html) は開発サーバーで使える。左のJSONを編集すると、右の平面図と下の「変換後の Object Tree」が更新される。白はドア、青は窓、橙は開始位置。エラーが出たら対象の部屋や開口を修正する。

「3Dで歩く」は同じタブの一時データを使う。ブラウザーの「戻る」で編集を続けられる。「JSONを保存」はファイルをダウンロードする。プロジェクトに採用するには [plan.json](../src/samples/floorplan/plan.json) をその内容で更新する。[通常の3D表示](http://localhost:5183/?model=floorplan) は常にプロジェクトのJSONを読む。

## 2室をつなぐ例

```json
{
  "floorHeight": 3.2,
  "wallThickness": 0.2,
  "rooms": [
    {
      "id": "hall",
      "position": [0, 1.5],
      "size": [8, 3],
      "doors": [{ "side": "north", "offset": 1, "width": 1.8 }],
      "objects": [{ "id": "lamp", "kind": "lighting", "lamp": "cascade" }]
    },
    {
      "id": "room-1",
      "position": [1, -3],
      "size": [6, 6],
      "height": 4,
      "wall": "#bbd5d0",
      "windows": [{ "side": "west", "width": 3, "bottom": 0.8, "height": 2 }],
      "objects": [
        { "id": "lamp", "kind": "lighting", "lamp": "pendant" },
        { "id": "table", "kind": "table", "position": [0, 0, -1], "size": [2, 0.8, 1], "color": "#966746" }
      ]
    }
  ]
}
```

廊下の北壁は Z = 1.5 − 3/2 = 0、隣室の南壁は Z = −3 + 6/2 = 0。壁芯がそろうので、廊下の北壁の X = 1 にドアを書くと隣室の南壁にも同じ穴が開く。室の奥行きを8に伸ばすなら、中心を [1, -4] に動かすと入口の位置が変わらない。

## 座標と寸法

旧 xrift-building の平面座標を踏襲する。上が北、右が東。単位は既定でm。

| 項目 | 意味 |
| --- | --- |
| `unit` | 建築寸法の倍率。cmで記入する場合は 0.01。省略した寸法と室内オブジェクトは常にm |
| `floorHeight` / `wallThickness` / `slabThickness` | 既定の天井高 3.2、壁厚 0.2、床・天井スラブ厚 0.15 |
| `rooms[].id` | 一意な部屋名。廊下も1室として記入。先頭の室の西端から1m、奥行き中央で東向きに開始 |
| `position` | 床中央 [X, Z]。東が +X、南が +Z |
| `size` | 壁芯間の [幅, 奥行き]。内寸は各値から壁厚を引く |
| `height` / `wall` | 部屋ごとの天井高と壁色。壁色は #rrggbb |
| `doors` / `windows` | 開口の配列。必須項目は side と width。door の高さは既定 2.15、窓の下端 bottom と高さ height は各 1.05 |
| `side` / `offset` | north・south は東へ正、east・west は北へ正。壁中央から開口中央までの変位で、既定は 0 |
| `objects` | 既存の [室内ノード](room-guide.md#tree) の配列。空なら家具・照明なし |

部屋同士の重なり、壁からはみ出す開口、隣室のないドアはエラー。ドアはどちらか一方に書く。旧形式のように両方に同じ位置・寸法で書いても1つにまとめる。窓は外壁に設け、発光面とベイク光源、通り抜け防止のコライダーを作る。日光用の固定窓を持つ `lighting.daylight` の代わりに `windows` を使う。

## ツリーと3D表示

[変換](../src/samples/floorplan/tree.ts) で `scene → room → children` のツリーを作る。室の位置は [X, 0, Z]。単体の机・小物や点光源は床中央から [X, Y, Z]、子は親からの相対座標。家具セットは従来の配置を南から北へ向けて展開し、指定した位置をオフセットとして加える。セットが室内に収まらない場合は寸法を広げるか単体の家具を使う。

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

[compilePlanTree(tree)](../src/samples/floorplan/compile.ts) で壁・床・天井・敷居、コライダー、ベイク用の区画、カリング用の Portal を組み立てる。各室は共有壁の内側半分を担当する。Reactで変更を反映する際は更新したツリーを新しい参照で渡す。現在はフロア全体を再生成する。

このモデルは1フロアの軸に平行な矩形室に対応する。旧Buildingの外構・屋根・材質キー、階段、residenceのインスタンス共有編集は対象外。大きい室でアトラスが収まらないときは、区画を分割する。
