# VTuberの一生の作業の決まり（人・bot共通）

## 始める前

- このrepoは、workflow-platformのプロジェクト `vtuber-life` です。作業はplatformの記録（GRの目標、WCの作業）で起票し、担当し、報告し、採用します。統括の決まりは workflow-platform の管理repo（`<ホーム>/dev/research-platform-root`）の `AGENTS.md` と `docs/COORDINATOR.md`、作業1件の流れは `docs/USAGE.md` にあります。
- 仕様は `docs/spec/` の写しです。仕様のファイルは変更せず、`docs/spec/PROVENANCE.json` に記録した SHA-256 と一致させます。`PROVENANCE.json` の出典の場所（`source_repository`）だけは、PCに依存しない `<ホーム>/…` の形で書き、それ以外の記録は変えません。仕様の解釈、暫定値、範囲の決定は、`docs/design/` の設計文書に書きます（型は管理repoの `docs/design/TEMPLATE.md`）。
- 仕様は「要求」「仕様案」「暫定」「拡張」を区別した草案です。仕様案と暫定値を確定した決定として扱わず、採るものは設計文書に理由と一緒に書きます。
- 仕様の文書は大きいので、丸ごと読まず、見出し（`grep -n "^# \|^## " docs/spec/spec-main.md`）から要る範囲だけを読みます。

## 技術の方針

- 外部依存、CDN、通信を使いません。ブラウザで動く vanilla JavaScript（ES modules）で書きます。Node（22以上）は試験と開発用のローカルサーバーにだけ使い、`npm install` はしません。
- 計算（`src/`）は、DOMとNodeのAPIから独立した純粋なロジックにします。画面（`ui/`）は計算の公開APIだけを使います。
- 乱数はseedから決まり、同じseedと同じ操作の列から同じ結果になります。計算に時計（`Date.now` など）を使いません。
- 調整値は `params/` のJSONに置き、コードに埋め込みません。仕様のパラメータ集（`docs/spec/params.json`）は参照元で、そのまま読み込みません。使う値は設計で選び、由来を書いて `params/` に置きます。
- 試験は `node --test`（node:test）です。受入条件（仕様の第22章）に対応する試験は、名前にAT番号を入れます（例 `AT03: ...`）。実装した部分だけを対応付け、実装していないATを合格と言いません。
- 調査資料（`research-data.md`、`stats-sample.json`）は設計の参照だけに使い、製品に同梱せず、読み込みません。新しい実検索、スクレイピング、実在の指標の取得はしません。
- 人物名・事務所名などの提供名は、名称の確認（仕様の第24章）が済むまで、テスト用のIDか仮の架空名にします。実在の名前を使いません。
- 生成AIの素材、外部アカウント、ログインを使いません。

## 変更と記録

- 作業ごとに、WCが用意する作業場所（worktree）で作業します。mainの置き場所（このフォルダ）と、リリースの専用worktree（`<ホーム>/dev/releases/vtuber-life/vX.Y.Z/vtuber-life`）は手で編集しません。
- commitは日本語の題名、英語の本文です。末尾に、空行を挟まない1つのまとまりで `Work:`、`Execution:`、`Co-Authored-By:` を付けます。
- `git add` はファイルを名指しします。履歴を書き換えません。push、公開、削除は利用者の許可に従います。
- 変更と同じ作業で、関係する文書（README、設計文書）を直します。
- 使い方の文書（README、AGENTS.md、`docs/versioning.md`、手順の節）には、初めて読む人のために今の構成と手順だけを書きます。日付、変更の経緯、前の方針、変えた理由は書かず、commit の本文、WC の報告、GR に残します。
- 設計文書（`docs/design/`）は型のとおり決定ごとに「決めた人・日付」を持ちます。記録（`docs/ai-context/`）は編集しません。
- repoのファイル、commit の文、WC の報告には、PCの絶対パス、PCのユーザー名、個人の名前やメールアドレスを書きません。repoの中は相対パスで、外の場所は `<ホーム>`、`<repo>`、`<リリースの専用worktree>` などの置き換えの名前で書きます。

## 版

[版付けの方針](docs/versioning.md)にあります。
