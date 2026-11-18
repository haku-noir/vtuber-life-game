# VTuberの一生

一人のVTuberの人生を、デビューから活動の区切りと後日談まで自動で進めて観察する、ブラウザのゲームです。仕様は [docs/spec/spec-main.md](docs/spec/spec-main.md)（v0.5）です。workflow-platformのプロジェクト `vtuber-life` として作ります。

## 今の状態

最初のリリース v0.1.0 を作っています。まだ遊べる形はありません。

v0.1.0 に入れる予定のもの（仕様の第21章）:

- 段階A（21.2）: 計算の核。人物、週と月の境界、再現性、保存、月次の台帳。動画だけの人生と配信の人生を、画面なしで最後まで動かす。
- 段階B（21.3）: 見て楽しめる一周。複合グラフ、レーダー、作品カード、二つの生活、同接に応じるコメント、少数の選択、上京、後日談。
- 21.8 の1つ目: 入力なしで始める（QS1）。全初期項目の自動決定と、その由来の記録。

年代比較（段階C）、夢と関連企画、キャラ設定の拡張、人生の位置、内容の拡張（段階D）は後の版です。

## 文書

- 作業の決まり: [AGENTS.md](AGENTS.md)
- 版付けの方針: [docs/versioning.md](docs/versioning.md)
- 設計: `docs/design/`。全体構成（部品の持ち主、状態、週と月の進め方、乱数、保存、調整値、試験）は [ARCHITECTURE.md](docs/design/ARCHITECTURE.md)
- 仕様の写しと出典: [docs/spec/](docs/spec/)。出典は [PROVENANCE.json](docs/spec/PROVENANCE.json)。2026-11-18に `C:/Users/maedalab/dev/vtuber-life-v3` から、内容を変えずに写しました（SHA-256は出典の記録と一致）。v3のパイロットのコード・試験・記録は写していません。
