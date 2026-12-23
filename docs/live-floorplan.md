# 歩きながら増築するフロアプラン

[2号室の前で試す](http://localhost:5183/?model=live-floorplan&room=2) ｜ [廊下の端から歩く](http://localhost:5183/?model=live-floorplan) ｜ [1室から始める](http://localhost:5183/?model=live-floorplan&rooms=1&room=1)

`live-floorplan` は [bay.json](../src/samples/live-floorplan/bay.json) に書いた廊下と部屋を1組ずつ東へ追加するサンプル。初期状態は2室。廊下の北側に各室の入口があり、1号室の向かいから屋外へ出られる。

## パネルの操作

廊下から入口に向かい、右の部屋番号の下を見る。PCは中央の照準を合わせてクリック、スマートフォンはタップ、VRはコントローラーのレイで選択する。

| ボタン | 動作 |
|---|---|
| 家具を変更 | 居間、ダイニング、仕事机、寝室、茶室、ピアノ、空室の順に切り替える。空室では「＋ 家具」で居間に戻る |
| 照明を変更 | ペンダント、スポット、赤青の2灯など7種類を切り替える |
| ＋ 植物 | 押すたびに植物、花器とカップを載せた飾り台、フロア灯を順に追加。最後は「小物を片付ける」で3つを外す。家具を変えても小物は残る |
| ＋ 3号室 | 最後の部屋だけに表示。廊下の突き当たりが開き、次の廊下と部屋ができる。次の追加ボタンは新しい部屋へ移る |

家具や小物の変更時は対象室、増築時は屋外の建設予定地に人がいれば「使用中」と表示する。入口に近すぎる場合は少し下がる。照明は室内に人がいても変更できる。

## JSONと更新処理

1. [bay.json](../src/samples/live-floorplan/bay.json) は単独で [間取りエディター](http://localhost:5183/editor/floorplan.html) に貼り付けて確認できる。先頭が廊下、次が部屋で、両方の幅は7.2 m。北のドアを室内へ、南のドアを屋外へ接続する。
2. [plan.ts](../src/samples/live-floorplan/plan.ts) の `liveWorldPlan` は各組を廊下の幅だけずらし、南の出口を最初の組に残す。新しい組の手前の廊下に東向きの開口を追加する。家具と照明の候補は `items` と `lamps`、追加するオブジェクトは [additions.json](../src/samples/live-floorplan/additions.json) の配列順で決まる。追加物を増やす場合は `extraLabels` にも操作名を加える。
3. `worldToTree` で建物・階・部屋・オブジェクトのツリーを作り、[compileWorldUpdate](../src/samples/floorplan/compile.ts) に前回のコンパイル結果を渡す。部屋の入力、隣室からの開口や上階の影響を比較して変更のないローカル区画を再利用する。室内変更時の再ベイクはその1室、増築時は元の突き当たりと追加した廊下・部屋の3区画。コライダーや可視判定用の開口も更新する。
4. [LiveFloorplan.tsx](../src/samples/live-floorplan/LiveFloorplan.tsx) が XRift の `useInstanceState` に各室の家具名、照明名、追加物の数を格納する。配列の長さが室数。メッシュとライトマップは各端末で生成する。インスタンスをまたぐ永続保存は行わない。開発版はリロード時に初期状態へ戻る。

## 設定と制約

- `?rooms=1` 〜 `12` で初期室数を指定し、`?edit=0` で操作パネルを隠す。12室はこのサンプルの上限。XRift公開時は [config.ts](../src/config.ts) に `model: 'live-floorplan'` を設定して再ビルドする。
- この例は1階建てで北向きの部屋を横に追加する。配置方向や壁厚を変更する場合は、パネル位置と廊下の接続方向も合わせる。通常の `floorplan` の任意の建物に操作パネルを付ける機能は含まない。
- `npm test` で [増築と室内編集](../tests/live-floorplan.test.mjs) を検査する。ビルド後の [配布版テスト](http://localhost:5183/tests/preview.html?livePlan=1) は操作パネルを通して植物追加、家具・照明変更、増築を順に実行し、結果をブラウザーのコンソールに出す。
