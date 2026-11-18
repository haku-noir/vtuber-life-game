# VTuberの一生

一人のVTuberの人生を、デビューから活動の区切りと後日談まで自動で進めて観察する、ブラウザのゲームです。仕様は [docs/spec/spec-main.md](docs/spec/spec-main.md)（v0.5）です。workflow-platformのプロジェクト `vtuber-life` として作ります。

## 今の状態

最初のリリース v0.1.0 を作っています。まだ遊べる形はありません。今あるのは計算の核（暦、乱数、決定的な数学、調整値の読込み、領域の差込口、状態と器、週と月の境界の進行、週の記録、月次の台帳、出来事と重大選択、観察の終わり、保存と読込み、停止と速度の制御、画面の入口 `src/api.js`）と、その試験です。核の試験は仮の領域で動かしています。

v0.1.0 に入れる予定のもの（仕様の第21章）:

- 段階A（21.2）: 計算の核。人物、週と月の境界、再現性、保存、月次の台帳。動画だけの人生と配信の人生を、画面なしで最後まで動かす。
- 段階B（21.3）: 見て楽しめる一周。複合グラフ、レーダー、作品カード、二つの生活、同接に応じるコメント、少数の選択、上京、後日談。
- 21.8 の1つ目: 入力なしで始める（QS1）。全初期項目の自動決定と、その由来の記録。

年代比較（段階C）、夢と関連企画、キャラ設定の拡張、人生の位置、内容の拡張（段階D）は後の版です。

## 構成と試験

- `src/core/`: 計算の核。`src/person/`、`src/activity/`、`src/life/`: 各領域の計算。`ui/`: 画面（これから作る）。ファイルの持ち主と、領域が核につながる差込口は [ARCHITECTURE.md](docs/design/ARCHITECTURE.md) のD1・D2にあります。
- `params/<領域>.json`: 調整値。値ごとに由来（仕様のパラメータ集の節など）、根拠区分、暫定かどうかを書きます（D11）。
- 試験: repo の直下で次を実行します。依存はなく、`npm install` は要りません（Node 22以上）。

```bash
node --test
```

- 仕様の受入条件に対応する試験は、名前が `ATnn: …`（一部だけなら `ATnn（一部）: …`）で始まります。`test/helpers/` の補助のファイルも、試験の数え方では1件ずつ「通過」として数えられます。

## 文書

- 作業の決まり: [AGENTS.md](AGENTS.md)
- 版付けの方針: [docs/versioning.md](docs/versioning.md)
- 設計: `docs/design/`。全体構成（部品の持ち主、状態、週と月の進め方、乱数、保存、調整値、試験）は [ARCHITECTURE.md](docs/design/ARCHITECTURE.md)。領域の設計は [PERSON.md](docs/design/PERSON.md)（人物と簡単スタート）、[ACTIVITY.md](docs/design/ACTIVITY.md)（活動・人気・収支）、[LIFE.md](docs/design/LIFE.md)（生活・イベント・活動の終わり）
- 仕様の写しと出典: [docs/spec/](docs/spec/)。出典は [PROVENANCE.json](docs/spec/PROVENANCE.json)。2026-11-18に `C:/Users/maedalab/dev/vtuber-life-v3` から、内容を変えずに写しました（SHA-256は出典の記録と一致）。v3のパイロットのコード・試験・記録は写していません。
