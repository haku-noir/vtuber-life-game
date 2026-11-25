# 全体構成と計算の核

## 目的と受入条件

- 実現すること（対応するgoalの目的）: 部品の境界、状態と保存の形、週と月の進め方、乱数と再現、調整値の置き方、画面との受け渡し、試験とAT番号の付け方を決め、計算の核（人物・名義・公開物の器、日付と週・月の境界、停止の理由、保存と読込み、月次の台帳）を実装する。仕様の2章、7章、17章、18章、21.2。
- 受入条件（goalの受入条件と同じ内容）:
  - 全体構成の設計がdocs/designにあり、採用されている
  - 同じseedと操作の列から同じ結果になり、保存して読み込んだ後の続きも同じになることを試験で確かめている
  - 週と月の境界、独立した停止の理由、選択待ちの保存と復元を試験で確かめている

## 背景と問題

v0.1.0（利用者が2026-11-18に決めた範囲: 仕様21.2の段階A、21.3の段階B、21.8の1つ目＝QS1とSetupProvenance）は、核と4つの領域（人物と簡単スタート、活動・人気・収支、生活・イベント・活動の終わり、画面）を別々のセッションが並行して設計・実装する。同じファイルを複数のセッションが編集しないこと、ある領域の乱数の使い方が別の領域の結果をずらさないこと、領域の実装の前に核の差込口と契約が決まっていることが必要なので、ここで先に決める。

前提にした事実（仕様の写し `docs/spec/` を読んで確認）:

- 時間は日付が正で、週は初公開日から連続する7日、月は暦月。境界は「次の週末、月初、公開・選択イベントの日、観察終了日」の最も早い日（7.1、7.2、7.5、6.1）。観察は最初の公開から180暦月（P-17a）。
- 停止の理由は手動、非表示、未回答の重大選択、終了・エラーを独立に持つ（2.3）。
- 乱数は人物・世界・活動・私生活・後日談・公開表現・表示装飾で分け、用途・イベントID・日付・対象IDをキーにする方式が基本案（18.1）。人物シード・V設定シード・世界シードは別（33.5、18.6）。
- 保存は版を確かめ、壊れた保存で原本を上書きしない（17.2〜17.4）。古い版は移行せず読み込まない（利用者、2026-11-15）。
- 仕様の調整値（params.json）はそのまま読み込まず、設計で選んで `params/` に由来と一緒に置く（AGENTS.md）。params.json の候補一覧には調査用の実在名の列（例: BGの「公開例」）がある。

この文書は、v0.2.0 の年代（[ERA.md](ERA.md)）、夢（[DREAM.md](DREAM.md)）、キャラ設定（[CHARACTER.md](CHARACTER.md)）の設計が核に求める部分（年代と夢の領域、世界の読取り口、後継の名義、利用者の操作、開始前の操作、発言の番号）も含む。

## 決定

### D1: コードを核・各領域・画面・人生の位置の持ち主に分け、持ち主だけがそのファイルを編集する

| 項目 | 内容 |
|---|---|
| 決めたこと | 下の表のとおり、ファイルごとに持ち主を1つ決める。領域は核のファイルを編集せず、D2の差込口に登録して核につながる。核が最初の実装で領域の空の入口（`src/<領域>/index.js`、`params/<領域>.json`）を作り、その後は各領域が持つ。 |
| 理由 | 4つのセッションが並行して編集しても衝突しない。仕様18.2の層（核・コンテンツ・アプリ制御・表示）を、読み書きの範囲の決まった部品に写せる。 |
| 検討した他の案 | 層ごと（計算・コンテンツ・表示）に分ける案: 1つの層を複数の領域が編集することになり、並行作業で衝突する。領域ごとに独立したエンジンを持つ案: 週・月の境界と保存が二重になり、7.1の確定順を守れない。 |
| 決めた人・日付 | Claude（vtl-core）、2026-11-18。仕様18.2と、並行の作業分け（利用者、2026-11-18）に基づく。年代・夢・人生の位置の持ち主は v0.2.0 の3つの設計（ERA D1、DREAM D1、CHARACTER の全体構成の変更）と統括の照合の決定（2026-11-24）に基づく。公開表現の持ち主は EXPRESSION D1 に基づく。 |

| 置き場所 | 持ち主 | 中身 |
|---|---|---|
| `src/api.js` | 核 | 画面が使う唯一の入口（D9） |
| `src/areas.js` | 核 | 組み込む領域の一覧（person、era、activity、life、dream、expression の順。開始の `slice.init` もこの順） |
| `src/core/` | 核 | 暦、乱数、決定的な数学、調整値の読込み、差込口、状態と器、境界の進行、週の記録、月次の台帳、出来事と選択、停止の制御、保存、核の表示用の読取り |
| `src/person/` | 人物と簡単スタート | PersonTemplate、CoreDisposition、NaturalSpeech、婚姻・家族の初期値、経歴、初期能力、Vの設定（RunSetupTemplate、CharacterProfileの初期値）、SetupProvenance、QS1 |
| `src/activity/` | 活動・人気・収支 | 形式と制作、公開、再生と発見、登録と解除、配信と同接、コメントの総数と代表文、作品の寿命、能力の伸び、活動の負荷（疲労）、活動の売上と受取、レッスン、配信開始の重大選択（付録A.1） |
| `src/life/` | 生活・イベント・活動の終わり | 本業・アルバイト、生活費と家賃、空き時間、友人・交際・家族、上京、休止と復帰、卒業（最終の活動終了）と転生の選択肢、後日談と観察終了時の生活の描写、結果の振り返り、生活の重大選択 |
| `src/era/` | 年代と所属 | 年代のプロファイル、機能の解禁と普及、モデルの方式、架空の事務所の年表と所属・契約、所属の出来事、開始設定の世界の部分、世界の読取り口の中身、別年代の置換、名前の正規化と照合（ERA.md） |
| `src/dream/` | 夢と関連企画 | 夢、到達の記録、演出の列、企画（公演・主題歌・ゲーム化・声の仕事）、夢の利用者の操作（DREAM.md） |
| `src/expression/` | 公開表現 | 見せたいキャラの履歴、演じることの安定と負担、公開された表現の出来事、視聴者の印象と呼び名、話題化・誤解・修復、見直しの操作（EXPRESSION.md） |
| `src/lifepos/`、`data/`、`tools/lifepos-build.js` | 人生の位置 | 人生の位置の計算の関数と、同梱の統計・周回の分布、分布を作る道具。領域ではない（`src/areas.js` に入れない。CHARACTER.md） |
| `names/`、`tools/check-names.js` | 年代と所属 | 提供名の確認の台帳と公開前の検査（ERA D14） |
| `ui/` | 画面 | 画面、グラフ、レーダー、保存先（ブラウザの保存とファイル書出し・読込み）、開発用のローカルサーバー（`tools/` も画面の持ち主） |
| `params/core.json` ほか | 各領域 | D11。`params/<領域>.json` をその領域が持つ（`ui.json` は画面） |
| `test/core/`、`test/helpers/`、`test/integration/` | 核 | 核の試験、共通の補助、領域をつないだ通しの試験 |
| `test/<領域>/` | 各領域 | 領域の試験 |
| `docs/design/ARCHITECTURE.md` | 核 | この文書 |
| `docs/design/<領域>.md` | 各領域 | 領域の設計（PERSON.md、ACTIVITY.md、LIFE.md、UI.md、ERA.md、DREAM.md、CHARACTER.md、EXPRESSION.md、CONTENT.md、OMAKASE.md） |
| `README.md` | 核 | 画面の領域は「遊び方」の節だけを書き足す |
| `package.json` | 核 | `"type": "module"` の印だけ（依存は書かない） |

- 領域どうしは互いのファイルを import しない。必要な情報は核の器（D3）か、期間の受け渡し欄（D2）を通す。核の器や受け渡し欄に足すものが要るときは、領域は自分で核を直さず、メモに書いて統括に伝える。
- 重大選択は、その効果が変える状態の持ち主が登録する（配信開始は活動、上京・仕事・休止・卒業は生活）。
- 表示の文章（日本語）は、出来事・選択を登録した領域が持つ文章関数で作る。画面は受け取った文を表示するだけにする。

### D2: 領域は登録式の差込口で核につながり、処理の順は核が段階と順番の番号で決める

| 項目 | 内容 |
|---|---|
| 決めたこと | 各領域の `index.js` は `{ id, version, register(reg) }` を書き出す。`register` で下の差込口に登録する。核は段階を固定の順に実行し、段階の中は番号の小さい順に実行する。番号は下の帯の中から各領域が選ぶ。同じ段階で同じ番号は登録時に拒否する。 |
| 理由 | 7.1と付録B.1の確定順を核が一か所で守れる。領域は自分のファイルだけで処理を足せる。番号の帯を先に決めれば、領域の間で並べ替えの相談が要らない。 |
| 検討した他の案 | 領域が核の進行関数を直接呼び足す案: 核のファイルを複数の領域が編集する。イベントの発行と購読だけでつなぐ案: 処理の順が登録の順に依存し、再現性と確定順を試験で固定しにくい。 |
| 決めた人・日付 | Claude（vtl-core）、2026-11-18。仕様7.1、7.6、付録B.1に基づく。v0.2.0 の差込口と番号の帯は ERA・DREAM・CHARACTER の全体構成の変更と統括の照合の決定（2026-11-24）に基づく。公開表現の帯は EXPRESSION の全体構成の変更に基づく。 |

差込口（`reg.<名前>`）:

| 差込口 | 役割 |
|---|---|
| `slice({ init, validate })` | 領域の状態 `state.areas.<id>`。`init(ctx)` が初期の値を返す（`ctx` で名義・チャンネル・公開物・能力・乱数・調整値・予定・台帳・記録が使える）。`validate(state, params)` は状態全体と自分の調整値を受け取り、問題の文の一覧（空なら正しい）を返す。核は月末・終了・保存・読込みのときに呼ぶ（試験用の `strict` では毎境界）（D3、D10） |
| `setup({ quickStart, describe, relocate?, options?, reroll?, pick?, check?, encodeSeed?, decodeSeed? })` | 人物だけが登録する。開始設定の生成（`quickStart({ params, seeds, choices })`。`choices = { entry, roll, fixed }` は CHARACTER D5。世界の項目 `world.*` は核が除いて渡す）と確認カード用の表示（D9）。任意の操作: `relocate({ params, setup, startYear })` は別年代の人物とVの設定（ERA D10。`{ person, runSetup, provenance }`）、`options({ params, setup })` は開始前の設定の項目 `{ items }`、`reroll({ params, setup, locks })` と `pick({ params, setup, key, id, text, blank })` は新しい `choices`、`check({ params, setup })` は `{ errors, confirms, notes }`、`encodeSeed({ params, setup, mark })` は `{ code, notice }`、`decodeSeed({ params, code, nameStatus, mark })` は `{ ok, seeds, choices, notices }` か `{ ok: false, reason }`（CHARACTER D5〜D7。`mark` は核が作るたねコードの生成器の印） |
| `worldSetup({ build, describe, options? })` | 年代だけが登録する。`build({ params, seeds, person, runSetup, base, overrides })` が開始設定の世界の部分 `setup.world` を作る（`seeds.v` は引き直しの回数で作り直したVシード、`base` は別年代の元の世界、`overrides.avatarMode` は固定したモデルの方式）。`describe({ params, setup })` は確認カードに足す行、`options({ params, setup })` は開始前の設定に足す項目の並び（ERA D1、D4、D10） |
| `world({ at })` | 年代だけが登録する。`at(view, day, personaId)` が世界の値（ERA D1 の表の形）を返し、核が `ctx.world.at` で写して渡す。`view` は読取り専用: `{ setup（凍結した開始設定）, run（startDate、endDate）, personas（名義の凍結した写し）, slice（年代の領域の状態の凍結した写し）, params }`。状態そのものは渡さない。値は view と日と名義だけで決まる（乱数を引かず、処理の日を見ない）。核は見え方の写しと日・名義ごとの値を覚えて使い回し、読取りのたびに名義の器（数と名義ごとの履歴の長さ。名義の欄は核の関数だけが変え、変えるたびに履歴に1行を足す）と年代の状態の JSON の文を前と比べ、どちらかが変わっていれば作り直す。ctx を作った時や処理の区切りには頼らない（境界の出来事と月初の抽選は ctx を先に作って後で使う） |
| `personaInit({ build })` | 人物だけが登録する。`build(ctx, { personaId, index, origin, fromPersona })` が後継の名義のVの設定（`{ label, nameId, … }`）を返す（ERA D8） |
| `voice({ build })` | 人物だけが登録する。`build({ params, setup, persona })` が名義の表示用の声（`style`、`catchphrase` など）を返す。入力は凍結した開始設定と、名義を作ったときに決まって以後変わらない欄だけ（`persona` は `{ id, label, nameId, settings, origin, predecessorId }` の凍結した写し）なので、読込みの後も同じ声になる。核は名義ごとに必要になったときに1度作って持つ（保存しない。CHARACTER D2） |
| `operation({ id, states, check, apply })` | 利用者の操作（RUNNING・CHOICE の間）。`id` は `<領域>.` で始め、`states` は `RUNNING`・`CHOICE` から選ぶ。`check(view, args)` は読むだけで、拒否の符号（英大文字の文字列）か null を返す（`view` は `{ area, date, state（状態の凍結した写し）, params, coreParams }`）。`apply(ctx, args)` が状態を変える（D9 の `game.act`。DREAM D5） |
| `setupView({ name, build })` | ゲームを作る前の読取り。名前は `<領域>.` で始める。`build({ params })` はその領域の調整値だけから作り、状態を読まない（DREAM の全体構成の変更8） |
| `planner({ id, order, run })` | 月初の計画（段階1） |
| `processor({ id, phase, order, run })` | 期間・結果・週末・月末の処理（段階3〜6） |
| `eventDef({...})` | 出来事の定義（D6） |
| `eventSource({ id, order, run })` | 定義の形に収まらない出来事の判定（段階7） |
| `choice({ id, version, track, textKey, visibility, priority, urgent, eligible, build, apply, omakase? })` | 重大選択の定義（D6）。`omakase: { pick(ctx, instance) }` はおまかせの対象の選択だけが持つ（OMAKASE D3。持たない選択はおまかせでも止まる） |
| `epilogue({ build })` | 生活だけが登録する。`build(ctx)` が後日談と観察終了時の描写を返す（D7） |
| `summary({ id, order, build })` | 結果の振り返りの節。`build(ctx)`。番号は下の帯 |
| `view({ name, build })` | 画面用の読取り（D9）。名前は `<領域>.<名前>`。`build({ state, params, args, displayRng, text, voiceOf })`（`voiceOf(名義id)` は名義の声。省けば今の名義、人物が声を登録していなければ null） |
| `text({ prefix, render, line? })` | 出来事・選択の文章。`textKey` の接頭辞（`<領域>.` で始まる）ごと。`render(textKey, args)` が日本語の文を返す。`line(textKey, args, { voice, ending })` は発言の番号のある記録の一言（文字列か null。CHARACTER D3） |

1回の境界の処理（D5）の段階と番号の帯:

| 段階 | 番号の帯（持ち主） |
|---|---|
| 1 月初の計画 `monthOpen` | 0 核（月の台帳を開く）、10〜19 生活（本業の収入、生活費、家賃、育児費）、30〜39 活動（制作1件分の確保、レッスン）、50〜59 夢、60〜69 公開表現、90 核（月ごとの出来事の抽選） |
| 2 予定の出来事と選択 | 核が日付・優先度・登録順で処理する（D6）。後継の名義のデビュー（D3）はその日の最初 |
| 3 期間の進行 `period` | 1〜9 年代（今の名義の所属とモデルの同期）、10〜14 生活（空き時間 `timeBudget` を書く）、15〜19 夢（企画の時間 `projectDemand` を書く）、20〜29 活動（制作、公開、配信、再生、登録、コメント、売上、練習、負荷）、30〜39 生活（仕事、関係、暮らし） |
| 4 結果の反映 `afterPeriod` | 10〜19 活動、20〜29 生活、30〜39 夢（到達の判定。7.6） |
| 5 週末 `weekClose` | 10〜19 活動（公開物ごとの週の値）、90 核（WeeklySnapshotの確定） |
| 6 月末 `monthClose` | 10〜19 活動（売上と受取の精算）、20〜29 生活、30〜39 夢、40〜49 公開表現、90 核（月の台帳を閉じる） |
| 7 境界の出来事 `events` | 10〜19 活動、20〜29 生活、40〜49 年代、50〜59 公開表現、90 核（条件型の出来事の判定） |
| 8 検査と確定 | 核（領域の `validate` を含む） |

結果の振り返りの節（`summary`）の番号の帯: 核 0〜9 と 90〜99、活動 10〜19、人物 30〜39、生活 50〜59、夢 60〜69、年代 70〜79、公開表現 80〜89。核は番号0に「名義の区間」の節（名義のテストID、デビューの日、活動中・休止中の期間、終わりの日と理由。15.5）を置く。

節の形（`summary.build(ctx)` が返すもの。画面の設計 UI D9 が描ける型の並び。違う形なら結果の確定でゲームを止める）: `{ titleKey, args, blocks }`。`blocks` は次の型の並び。

| 型 | 形 | 画面に渡す形（読取り `summary`） |
|---|---|---|
| 文 | `{ type: 'text', textKey, args }` | `{ type, text }` |
| 項目と値の組 | `{ type: 'pairs', items: [{ labelKey, args, value }] }`（value は文字列・数・null） | `{ type, items: [{ label, value }] }` |
| 年月と文の行 | `{ type: 'rows', rows: [{ date（日番号）か ym, textKey, args }] }` | `{ type, rows: [{ date（YYYY-MM-DD か null）, ym, text }] }` |
| 作品 | `{ type: 'releases', ids: [公開物id] }` | `{ type, ids }` |

`titleKey`・`textKey`・`labelKey` は節を登録した領域の接頭辞で始める。

処理に渡す `ctx`:

- `ctx.phase`、`ctx.from`、`ctx.to`（期間 `[from, to)` の日番号）、`ctx.date`（その処理の既定の日）、`ctx.ym`（暦月 `YYYY-MM`）、`ctx.weekIndex`。日付を取る関数は処理の窓の中の日だけを受け付ける: 開始（`slice.init`）・月初・予定・選択はその日、期間の進行と結果は `[from, to)`、週末と月末は確定する週・月の最後の日、境界の出来事は `to`。予定は窓の最小の日（月初・予定・選択はその日、それ以外は `to`）以降で、観察の終わりより前だけ（終わり以降は予定せず `null` を返す）。
- `ctx.state`: 状態全体。自分の領域の `state.areas.<id>` だけを直接書き換え、他の領域の `areas.<id>` は読まない。核の器は下の関数だけで変える。
- `ctx.params`（自分の領域の値）と `ctx.coreParams`。他の領域の調整値は読めない。
- `ctx.rng`: その領域に結び付いた乱数（D8）。
- 核の関数:
  - `ctx.persona`: `get`、`list`、`current()`（今の名義: 終わっていない最後の名義。準備中を含む）、`setStatus(id, status, reason)`、`setLiveMode(id, mode, reason)`、`setFormat(id, format, reason)`、`successor({ origin, reason, debutDay })`（選択の `apply` と予定の出来事の `apply` の中だけ。D3）。変更は日・前後の値・理由・領域を名義の履歴に残す。`ended` になったら核がそのチャンネルの終了日を入れる。領域は最初の名義（`personas[0]`）でなく今の名義を使う。
  - `ctx.world.at(day, personaId)`: 世界の値（年代の時代の区分、機能の解禁、普及の倍率、名義の所属・契約・支援・モデル。形は ERA D1 の表）。`day` を省けば処理の日、`personaId` を省けば今の名義。観察の範囲の日だけ。年代が登録していなければ中立の値（倍率はすべて1、Shorts は使える、所属なし、モデル `2d`）。
  - `ctx.channel`: `get`、`list`。`ctx.release`: `create({ channelId, kind, status, costYen, data })`（idを返す）、`setStatus`、`publish(id, date)`、`addTotals(id, { views, workComments, subscribersGained })`、`setData`。`ctx.skills`: `get`、`atDebut`、`add(axis, delta)`（0〜100に収める）。
  - `ctx.metrics`: `add(channelId, 欄, 値)`（期間の進行と結果の段階）、`max(channelId, 'specialPeakConcurrent', 値)`、`setAttribution(channelId, data)`（週末の段階だけ）。
  - `ctx.ledger`（D4）、`ctx.events.record(spec)`（定義を通さない記録。記録のidを返す。`line: true` で発言の番号を付ける。D6）、`ctx.schedule.event(defId, date, payload)`／`ctx.schedule.choice(choiceId, date, payload)`（D6）。
  - `ctx.decision`（選択の `build`・`apply` の中だけ `{ decisionId, optionId }`。選択の結果の抽選はこのidをキーに入れる）、`ctx.end('final_end')`（選択の `apply` と予定の出来事の中だけ。D7）、`ctx.devlog`（候補になった理由などの開発ログ。保存しない。12.3）。
  - おまかせの `pick(ctx, instance)` の `ctx` は読むだけの窓（段階 `omakase`。OMAKASE D3）: 状態、調整値、名義・チャンネル・公開物・能力の読取り、`ctx.ledger` の `cash`・`available`・`reserved`・`month`、`ctx.world.at` と、`ctx.omakase`（`disposition`＝人物の基本気質の8軸、`distance`＝`runSetup.policy.distance`、`score(rule)`＝重みと理由の行）だけが使える。`ctx.rng`・`schedule`・`events`・`metrics`・`period`・`decision`・`end`・`devlog` は触れば例外でゲームが止まる。`strict` では `pick` の前後で状態のハッシュを比べ、変わっていれば止める。`instance` は選択待ちの凍結した写し。`score` は `src/core/omakase.js` が書き出す純粋な関数 `score(rule, { disposition, distance, params })` で、領域が import してもよい（公開表現の畳んだ見直し。EXPRESSION D10）。
- 期間の受け渡し欄 `ctx.period`（その期間だけ有効で、保存しない）:

| 欄 | 書く | 読む | 中身 |
|---|---|---|---|
| `timeBudget` | 生活（period 10〜19） | 活動 | `availableHours`: 期間 `[from, to)` の合計で、本業・通学、ケア、生活、休養を引いた残りの時間（0以上）。日ごとの内訳などほかの欄は生活が足してよく、活動は v0.1.0 では読まない |
| `activityHours` | 活動（period 20〜29） | 生活 | `{ total, project, … }`: 期間内に活動に使った時間（友人と会う時間が減る等の経路のため）。`project` は企画に回した時間（DREAM D10） |
| `projectDemand` | 夢（period 15〜19） | 活動 | `{ hours, items: [{ projectId, hours, weights }] }`: 企画が求める時間（DREAM D10）。核は期間ごとに `null` で用意する |

生活が `timeBudget` を書かないときは `null` とし、活動は活動に使える時間を0として扱う。領域の試験では補助 `withPeriodSlot`（D12）で欄に値を入れる。

- 公開物は、作った領域にかかわらず、そのチャンネルの活動が再生と登録を計算する。活動以外の領域が作る公開物は `data.source` に自分の領域の id を入れる（DREAM の全体構成の変更5）。

### D3: 状態を、開始時に固定する設定、器、領域の状態、記録に分けて1つのJSON文書で持つ

| 項目 | 内容 |
|---|---|
| 決めたこと | 状態は関数やクラスを含まない1つのJSON文書とし、下の表の部分に分ける。開始設定（PersonTemplate、RunSetupTemplate、SetupProvenance）は開始時に凍結し、以後変えない。人物・名義・チャンネル・公開物・能力は核の器に置き、核の関数だけで変える。領域の内部の状態は `state.areas.<id>` に置く。記録（週、台帳、出来事）は追加だけにする。日付は1970-01-01を0とする整数の日番号、金額は整数の円、ID は種類ごとの連番（`ps1`、`ch1`、`rl0001`、`ev000001` 等）。 |
| 理由 | 17.1の論理データを、変わらないもの・変わるもの・積み上がるものに分けると、保存・検査・再現の試験が単純になる。器を核に置くと、活動と生活が互いの実装を待たずに名義の状態や公開物を参照できる。 |
| 検討した他の案 | 領域ごとに別の文書を持つ案: 保存と確定が領域ごとに分かれ、原子的な確定（7.1）ができない。クラスのインスタンスで持つ案: 保存と読込みに変換が要り、凍結・複製・比較が難しい。日付を文字列で持つ案: 日数の計算のたびに変換が要る（表示用の読取りでだけ `YYYY-MM-DD` にする）。 |
| 決めた人・日付 | Claude（vtl-core）、2026-11-18。仕様17.1、16.2、18.4に基づく。世界の部分・別年代のつながり・後継の名義・発言の番号は v0.2.0 の ERA D1、D8、D10、CHARACTER D3 に基づく。おまかせの状態と回答の決めた人は OMAKASE D2、D6（v0.3.0）に基づく。 |

| 部分 | 中身と持ち主 |
|---|---|
| `run` | runId、版（D10）、シード（D8）、`startDate`（デビュー日＝最初の公開日。`setup.person.startDate` を写す）、`endDate`、`date`（確定済みの日）、`status`（D7）、`stepCount`、`end`（終了の理由と日）、`lineCount`（発言の番号。D6） |
| `setup`（凍結） | `person`（PersonTemplate。人物が作る）、`runSetup`（RunSetupTemplate。Vの設定、初期の活動形式・liveMode・方針）、`provenance`（SetupProvenance）、`world`（年代が作る世界の部分。年代がなければ null。ERA D1）、`link`（別年代の人生だけ: `{ kind: 'alternate_era', baseRunId, baseStartYear }`。ERA D10）。核が読むのは `person.startDate`、`person.birthDay`（実年齢の表示用の日番号）、`person.skillsInitial`、`runSetup.persona`（名義のテストID、名前の台帳のid、形式、liveMode）、`link` と、おまかせの決め方に使う `person.coreDisposition`・`runSetup.policy.distance`（`ctx.omakase` で `pick` に渡す。OMAKASE D3）だけ |
| 器 `skills` | 8軸（singing、drawing、dance、gaming、talk、collaboration、planning、editing。P-22の順）の現在値0〜100と、デビュー時の値。初期値は人物、伸びは活動が `ctx` の関数で変える |
| 器 `personas` | 名義: id、label（テストID）、nameId（名前の台帳のid。自由入力の名前は null）、status（`preparing`／`active`／`hiatus`／`ended`。15.1）、channelId（準備中はまだ null）、liveMode（`off`／`one_off`／`regular`。4.2）、形式、settings（後継の名義のVの設定。最初の名義は null で開始設定を使う）、predecessorId、origin（`initial`／`reincarnation`／`audition`／`independence`／`dissolution`）、createdDay、debutDay、状態と liveMode の履歴（日と理由） |
| 器 `channels` | id、personaId、登録者数（整数）、開設日、終了日 |
| 器 `releases` | 公開物: id、channelId、種類、状態（`planned`／`in_production`／`published`／`cancelled`＝作りかけで名義が終わったもの）、作成日、公開日、制作費、累計（再生、作品コメント、登録の寄与）、`data`（活動が持つ小さな値）。公開日は処理の窓の中、参照先は存在するものに限る（AT15）。種類（`video`、`shorts`、`music`、`stream_video`）と名義の形式（`video`、`shorts`、`music`、`stream`、`mixed`）の値は活動の設計（ACTIVITY.md）が決め、核は id の形だけを検査する |
| `areas.<id>` | 領域の内部（例: 活動の制作の順番待ち・常連・発見の状態、生活の仕事・居住・関係・家族）。形は領域の設計が決める |
| `week` | 進行中の週の集計（チャンネルごと） |
| `weeks` | WeeklySnapshot（D4） |
| `ledger` | 月次の台帳と資金（D4） |
| `events` | EventRecord（D6） |
| `schedule`、`pending`、`decisions` | 予定の出来事・選択、選択待ち、回答済みの記録（D6）。回答の行は決めた人 `by`（`player`・`omakase`）と回答した時点の `step` を持つ。おまかせが重みの合計0で止めた選択待ちは `undecided: true` を持つ（OMAKASE D5〜D7） |
| `epilogue`、`summary` | 後日談・観察終了時の描写、結果（D7） |
| `opLog` | 利用者の操作の列（回答、観察の終了、後日談の終わり、利用者の操作 `act`）。日と stepCount 付き（D8の再現の試験に使う）。おまかせの決定は入らず、入り切りの操作だけが入る（OMAKASE D7） |
| `omakase` | 重大な選択のおまかせ `{ on, since }`（`since` は入れた日。切ってあれば null）。初めは切ってある（OMAKASE D2） |

- 開始（`startRun`）の順: 状態を作る → 人物の `setup.person.life.openingBalanceYen` を初期の資金として台帳に入れる（取引id `core|opening`）→ 第1週を開く → 領域の `slice.init` を `src/areas.js` の順（person、era、activity、life、dream、expression）に呼ぶ。核が読む人物の欄は `startDate`、`birthDay`、`skillsInitial`（下の8軸のidをキーにしたオブジェクト）、`life.openingBalanceYen` と、`runSetup.persona` の `label`・`format`・`liveMode`。
- 最初の名義とチャンネルは核の `startRun` が `setup.runSetup.persona` から作り、デビュー日から `active` にする。最初の公開物（デビュー作品または初配信）をデビュー日に公開するのは活動の `slice.init` の役目にする（2.1）。
- 後継の名義（転生・オーディションの合格・独立・解散。ERA D8）: `ctx.persona.successor({ origin, reason, debutDay })` で、核は今の名義を `ended` にし（チャンネルの終了日はその日）、新しい名義を `preparing`（チャンネルなし）で作り、Vの設定を人物の `personaInit` から受け取り、`debutDay` に核の予定（種類 `debut`）を置く。その日の最初に名義を `active` にし、新しいチャンネル（登録者0、開設日＝その日）を開いて進行中の週に入れる。形式と liveMode は前の名義のもの（`one_off` は `off`）。観察の終わりの日は変えず、登録者を合算しない。`debutDay` が観察の終わり以後なら、名義は準備中のまま終わる。
- 人物の固定の情報（気質、NaturalSpeech、婚姻・家族の初期値、経歴）は PersonTemplate に入れ、変化する家族・仕事・居住は生活の `areas.life` に置く。

idの接頭辞（重ならない。数字は1からの連番）:

| 接頭辞 | もの | 作る |
|---|---|---|
| `ps` | 人物（`ps1`） | 人物 |
| `np`、`nc` | パートナー、子 | 人物（開始時）、生活（その後） |
| `fr` | 友人 | 生活 |
| `pn` | 名義（`pn1`） | 核 |
| `ch` | チャンネル（`ch1`） | 核 |
| `rl` | 公開物（`rl0001`） | 核（活動が `ctx.release.create` で頼む） |
| `ev` | 出来事の記録（`ev000001`） | 核 |
| `sc` | 予定（`sc000001`） | 核 |

領域の中だけで使う id（年表の行など）は、その領域の頭文字で始まる接頭辞（生活は `l`、活動は `a`、人物は `p`）にし、上の表と重ねない。選択待ちの id は `<選択のid>@<日>`。

### D4: 日付で進め、週は初公開日から7日ごと、月は暦月で、1回の処理の期間は1つの週と1つの月の中に収める

| 項目 | 内容 |
|---|---|
| 決めたこと | 暦は核が日番号から自前の整数計算で求める（グレゴリオ暦、うるう年を含む）。第k週は `[startDate+7(k-1), startDate+7k)`、最後の週は `endDate` で切って `partial: true`。月は暦月で、最初と最後の月は観察した日だけの部分月。`endDate` は `startDate` から `run.periodMonths`（180）か月後の同じ日（その月にその日がなければ翌月1日。180か月なら2月29日の開始だけが当たる）で、`[startDate, endDate)` がちょうど180暦月になる。1回の処理の期間 `[from, to)` は、次の週の始まり、次の月の始まり、予定の出来事・選択の日、`endDate` のうち最も早い日で切る。このため期間は必ず1つの週と1つの暦月の中にある。 |
| 理由 | 7.1、7.2、7.5、6.1をそのまま写せる。期間が週・月をまたがないので、週の集計と月の台帳に期間を分けて配る処理が要らない（月をまたぐ週は月初で分かれる。7.2）。`Date` を使わないので時計に触れず、どの環境でも同じ日付になる。 |
| 検討した他の案 | 1日ずつ進める案: 境界の数は同じでも呼出しが約5,500回になり、表示の更新と保存の目安が作りにくい。月を4週とみなす案: 仕様が禁じている（2.2、7.5）。`Date.UTC` を使う案: 時計ではないが、計算から `Date` を一律に締め出す決まり（D8）を単純に保つため使わない。 |
| 決めた人・日付 | Claude（vtl-core）、2026-11-18。仕様2.2、6.1、7.1〜7.5、P-17a、P-22に基づく。 |

週の記録（WeeklySnapshot、チャンネルごと。付録A.2、6.1、17.1）:

- weekIndex、startDate、endDate（含まない）、partial、channelId、`subscribersStart`、`newSubscribers`（G）、`unsubscribers`（U）、`subscribersEnd`（S）、`regularStreamMinutes`、`regularViewerMinutes`、`averageConcurrent`（C）、特別配信の最高同接、`videoViews`、ライブチャット数、作品コメント数、eventIds、`attribution`（形は活動が決める）。
- 活動は期間ごとに `ctx.metrics.add` で足す。人数・回数の欄（`newSubscribers`、`unsubscribers`、`videoViews`、`liveChatCount`、`workCommentCount`）は0以上の整数、分の欄（`regularStreamMinutes`、`regularViewerMinutes`）は0以上の数。G と U はその場でチャンネルの登録者数に反映し、U が登録者数を超えれば例外にする。特別配信の最高同接 `specialPeakConcurrent` は `ctx.metrics.max` で最大値を集める（なければ `null`）。週の `attribution` は活動が週末（段階5の番号10）に `ctx.metrics.setAttribution` で渡す。核は週末に `S = subscribersStart + G − U` を検査して確定し、`C = 視聴者分 ÷ 配信分`、配信分が0なら `null` にする（6.4、AT07）。名義・チャンネルの終了後と観察の終了後は週を作らない（0で埋めない。AT08）。最後の週（観察の終わりで閉じる週）の `eventIds` には、終わりの日の記録（最終の活動終了の選択など）も入れる。週の途中で開いたチャンネル（後継の名義のチャンネル。D3）の最初の週は、その週の始まりの日を `startDate` に持ち、週の番号はその週の番号から続く（準備中の週は作らない）。
- 進行中の週は、確定した期間の分だけを `partial: true` の週として読み出せる（7.3）。

月次の台帳（MonthlyLedger。9.2、9.3、7.2、P-22）:

- 月ごとに `ym`、暦月の日数、観察した日の範囲、按分の係数（観察した日数 ÷ 暦月の日数）、開いた・閉じた印、記入の列、不足の記録を持つ。
- 記入は `{ txId, date, area, kind, category, amountYen, cash, paidYen }`。`txId` の形は全領域で共通の `<領域>|<区分>|<キー>…`（`ctx.ledger.txId(区分, キー…)` が作る。部分に `|` を含めない。例 `life|rent|2019-04`、`activity|production|rl0012`）。人生全体で一意で、同じ `txId` の2回目は例外にする（月額の二重適用を防ぐ。7.2）。金額は整数の円で、端数の切捨ては記入する領域が行う。閉じた月には記入できない。
- 種類 `kind`: `opening`（初期の資金。核だけ）、`jobIncome`（本業収入）、`receipt`（本人受取）、`otherIncome`、`sales`（活動売上。現金でない記録）、`activityCost`、`livingCost`、`otherCost`。売上と受取と利益を混ぜない（9.2）。
- 資金は整数で負にしない。`ctx.ledger` の関数:
  - `cash()`、`available()`（確保分を除いた額）、`reserved(key)`、`month(day)`（その暦月の情報 `{ ym, monthDays, from, to, factor, planned, closed }` を凍結して返す読取り。記録を作らず、観察の終わりより後の日は最後の月に寄せ、開始より前の日は拒む）。
  - `receive({ txId, kind, category, amountYen, date })`: 現金の入り（`jobIncome`、`receipt`、`otherIncome`）。
  - `pay({ … })`: 義務の支払い（生活費、引越しなど取りやめられない費用）。確保分を除いた資金から払える分だけ払い、残りを「生活上の不足」として記録し、`{ paidYen, shortYen }` を返す。確保分には手を付けない（承認済みの制作予算を先に確保する9.3）。
  - `spendOptional({ … })`: 任意の支出（レッスン、準備費など）。確保分を除いた資金で全額払えるときだけ払い、`true`／`false` を返す。不足を作らない。
  - `reserve({ key, amountYen })`: キー付きの確保。全額あるときだけ確保して `true`。同じキーの2回目は例外。`release(key)` でやめる。
  - `payFromReserve({ key, txId, kind, category, amountYen, date })`: 確保分からの支払い（額は確保分以下）。確保は消え、残りは使える額に戻る。
  - `recordSales({ txId, category, amountYen, date })`: 現金でない売上の記録。
  - 借入や退職を核は行わない（AT09）。
- 月の計画は月初（または観察の最初の日）に一度だけ、精算は月末（または観察の最後）に一度だけ行う。印は月ごとに保存するので、保存・読込みの後も重ならない（AT06）。
- 観察が早く終わった月（最終の活動終了、利用者の観察の終了）は、閉じる前に観察した範囲の終わりを終わりの日に縮め、按分の係数を「観察した日数 ÷ 暦月の日数」に直す（月の初日に終わった月は0）。月初の計画で払った額は戻さない。

### D5: 1回の進行は「月初の計画→予定の出来事と選択→期間の進行→結果→週末→月末→境界の出来事→検査と確定」の順に1つの境界まで行う

| 項目 | 内容 |
|---|---|
| 決めたこと | `advance()` は1回で次の境界まで進む。順序は下のとおり。重大選択は、その日の期間の進行の前に止まる。月の計画と精算、週の確定は印と `txId` で一度だけ行う。 |
| 理由 | 7.1の8段階と付録B.1を、選択待ちの保存が単純になる形に並べた。選択は「境界の日の、期間を進める前」で止まるので、選択待ちの保存は確定済みの状態と選択の内容だけでよく、途中の期間を保存しない。7.3が求める日付・段階・週の途中の集計・月の支払台帳・適用済みの効果・乱数のキーは、すべて確定済みの状態とD8のキーで復元できる。 |
| 検討した他の案 | 付録B.1のとおり期間を進めた後に選択で止め、途中の作業状態を保存する案: 保存に確定前の状態の写しが要り、読込みの検査と二重処理の防止が複雑になる。境界ごとに全部の段階を毎回呼ぶ案: 月初・月末でない境界で空の呼出しが増えるだけで利点がない。 |
| 決めた人・日付 | Claude（vtl-core）、2026-11-18。仕様7.1、7.3、7.6、付録B.1に基づく。 |

`advance()` の手順（`D` は確定済みの日）:

1. 状態が RUNNING でなければ何もしない（選択待ち・終了後・エラー後）。
2. `D` の月の計画がまだなら、月初の計画（段階1）を行う。
3. `D` 以前の予定を日付・優先度・登録順に処理する。後継の名義のデビュー（D3）は同じ日のほかの予定より先に処理する。出来事なら効果を適用して記録する。重大選択なら前提を再検査し（7.3）、成り立たなければ取り消して記録する。同じ暦月の重大選択が上限（D11の `choices.maxMajorPerMonth`、初期値1）に達していて緊急でなければ翌月の初日へ延ばす（観察の終わりを越えるなら取り消す）。それ以外は選択待ちを作り、状態を CHOICE にして返す。おまかせが入っていて選択の定義が `omakase` を持つなら、同じ進行の中で `pick` と引きで選択肢を決め、プレイヤーの回答と同じ処理で適用して、そこで返す（状態は RUNNING、`stepCount` はプレイヤーが答えるときと同じ。OMAKASE D5）。
4. `to` を D4の規則で決め、`[D, to)` の期間の進行（段階3）と結果の反映（段階4）を行う。
5. `to` が週の始まりか `endDate` なら週末の処理（段階5）、`to` が月の始まりか `endDate` なら月末の処理（段階6）を行う。
6. `to` が暦の境界（週の始まりか月の始まり）なら、その日の境界の出来事（段階7）を判定する。予定の日で増えた境界では判定しない（結果が境界の数に依存しないため。D8）。出来事はその日の記録にし、重大選択は `to` の日の予定にする（次の `advance()` の手順3で止まる）。
7. 検査（段階8）を行い、`run.date = to` として確定する（到達の判定は結果の反映の夢の帯で行う）。`to = endDate` なら観察の上限による終了（D7）に進む。
8. 返り値は `{ status, from, to, weekClosed, monthClosed, newEvents, saveHint }`。`saveHint` は月末、選択の出現と回答、後日談・結果の確定で `true`（17.2の保存の時点の目安。実際に保存するかは画面が決める）。`saveHint` が `true` の時点では、`strict` でなくても領域の `slice.validate` を含めた全部の検査をしてから返す。

- 原子性: 1回の進行や回答の途中で例外か検査の失敗が起きたら、領域が投げた `RefusedError` を含めて、そのゲームはエラーの状態になり、以後は進行も保存もできない（状態を変えた後かもしれないため）。利用者の操作の拒否（選択待ちがない、選択肢がない、終わった後の操作）は状態を変える前に投げ、ゲームを止めない。利用者は最後の保存から再開する。保存は確定の後にだけ行えるので、確定前の状態が保存に入ることはない。保存の作業（work 3）は、エラーの状態のゲームの保存を拒む。
- 未来を先に見せない（7.4）: 核は次の境界より先を計算しない。表示用の読取りは確定済みの状態だけを返す。

### D6: 出来事と重大選択の仕組みは核が持ち、内容は各領域が定義として登録する

| 項目 | 内容 |
|---|---|
| 決めたこと | 核は出来事の定義の形（12.2）、候補の絞込み・重み・再発間隔・一度限り・競合グループ・優先度の処理（12.3）、予定、選択待ち、回答の一度だけの適用、月の重大選択の上限を持つ。出来事と選択の中身、文章、重み・効果量は、その状態の持ち主の領域が定義と調整値で持つ。 |
| 理由 | 活動（配信開始）と生活（上京、卒業）の両方が重大選択を持つ。仕組みを核に置けば、活動と生活が互いの実装を待たずに並行して作れる。選択の内容を選択待ちに固定して保存するので、回答時に再抽選しない（付録A.1）。 |
| 検討した他の案 | 生活の領域が出来事の仕組みを持つ案: 活動が生活の実装を待つことになり、並行作業の前提が崩れる。領域ごとに独自の仕組みを持つ案: 月の上限、延期、取消し、保存の形が領域ごとに分かれる。 |
| 決めた人・日付 | Claude（vtl-core）、2026-11-18。仕様12.1〜12.3、7.3、付録A.1に基づく。月ごとの抽選の鍵は v0.2.0 の ERA D11、発言の番号は CHARACTER D3 に基づく。おまかせの決定は v0.3.0 の OMAKASE D3〜D6 に基づく。 |

- 出来事の分類（12.1）: `daily`（日常）、`milestone`（節目）、`major`（重大選択）。どちらの生活の出来事かを `track: 'v' | 'life'` で持つ（二つの生活の表示。5.2）。
- 定義 `eventDef`: id、version、area、category、track、trigger（`monthly`＝月初に月ごとの確率で抽選し、その月の観察日から日を選んで予定にする／`boundary`＝暦の境界ごとに条件だけで判定）、`eligible(ctx)`、`weight`（`monthly` だけ。月ごとの発生確率0〜1で、数、自分の調整値の名前、`(ctx) => 数` のどれか。`boundary` は持たない）、`cooldownMonths`（同じ定義が次に起こるまでの暦月の数）、`once`、`group`（競合グループ。同じ抽選で当たったものは優先度の高い1件だけ）、`priority`、`apply(ctx, inst)`（`inst = { defId, date, payload }`。記録に入れる `{ args, targetIds, effects, visibility }` を返す。`false` なら記録しない）、textKey、公開範囲（`public`／`private`）。`major` は `apply` の代わりに `choice` の id を持つ。予定の日にも `eligible` を確かめ直す。同じ定義の予定（月の上限で延びた選択を含む）が残っている間は、その定義を重ねて抽選しない。乱数のキーは出来事のid・月または日・対象id（D8）。月ごとの抽選と、その月の中の日の抽選の鍵は、暦月でなくデビューの月を0とする月の番号 `m<k>` にする（別年代の人生でも k 番目の月は同じ一様乱数になる。ERA D11）。`apply` の返り値に `line: true` を入れると発言の番号が付く。
- 重大選択 `choice`: id、version、track、textKey、visibility（既定 `private`）、priority、`urgent`（生活上の緊急事項。月の上限の例外。7.3）、`eligible(ctx, payload)`、`build(ctx, payload)`（その時点の事実と選択肢。形は `{ textKey, args, situation: { textKey, args }, facts: [{ textKey, args }], supportCard, options: [{ id, textKey, args, facts: [{ textKey, args }] }] }`。`situation`・`facts`・`supportCard` は省いてよい。`facts` は「分かっていること」（費用・時間・暮らしの変化）の文の行。選択肢は2つ以上。費用・日付など回答で変わらない内容をここで固定する。支援の案内を添える選択は `supportCard: true` か `args.supportCard: true`）、`apply(ctx, inst, optionId)`（記録に入れる `{ args, targetIds, effects, visibility }` を返す。結果の抽選は `ctx.decision` の decisionId と optionId をキーに入れる）。
- 選択待ち（PendingDecision）: decisionId（`<定義id>@<日>`。同じ選択が同じ日に2度目なら `<定義id>@<日>#2` のように番号を足す）、定義のidと版、日、`build` の結果、乱数のキー。保存に入り、読込み後も同じ内容で回答できる（7.3）。`apply` には `build` の結果の凍結した写しを渡す。
- 境界の出来事（`trigger: 'boundary'`）は条件だけで起こし、抽選しない（`weight` は書かないか1。それ以外は登録で拒む）。確率で起こすものは `monthly` にする。判定は暦の境界（週の始まり・月の始まり）だけで、開始の日には判定しない（開始の日の事実は `slice.init` で記録する）。
- `ctx.end('final_end')` は選択の `apply` と予定の出来事の `apply` の中だけで使える。`eligible`・`build` の中で呼ぶと例外になり、ゲームが止まる。
- 回答 `choose(decisionId, optionId)`: 今の選択待ちのidと選択肢が一致するときだけ、一度だけ適用する。2回目や古いidは拒否する（AT04）。回答は出来事の記録（選んだ選択肢付き）と `opLog` に残る。
- おまかせの決定（OMAKASE D3〜D6）: 選択待ちを作った時点でおまかせが入っていて、定義が `omakase` を持つときだけ。`pick` が返す選択肢ごとの重み（0以上）を選択待ちの選択肢の並びに並べ、世界のシードとキー `core|omakase|<decisionId>` の一様乱数で1つを選び、`choose` と同じ回答の処理で適用する。重みの合計が0なら止める。入れる前に作った選択待ちは決めない。月の重大な選択の上限に数える。操作の列には残さない。選択の記録の「選択と回答」は `by`（`player`・`omakase`）と `because`（おまかせが選んだ選択肢の理由の行。1〜`omakase.becauseMax` 行。textKey は `core.omakase.` か選択の領域の接頭辞。プレイヤーは空）を持つ。
- 出来事の記録（EventRecord。17.1）: id、定義のidと版（定義のない記録は `null`）、area、日、weekIndex、ym、category、track、対象id、textKey と文章の引数、選択と回答、効果の要約、公開範囲、優先度。文章は表示のときに `text` の関数で作る（保存には引数だけを入れる）。選択の記録の「選択と回答」には、選んだ選択肢の textKey と引数も入れる（読取りで「選んだ選択肢の文」を出すため）。処理の中で事実が決まった出来事は `ctx.events.record({ category: 'daily'|'milestone', track, visibility, textKey, args, targetIds, effects, priority, date, line })` で定義なしに記録でき、記録のidが返る。`line: true` の記録には、核が `run.lineCount` を1増やした発言の番号 `lineNo` と、記録を書いた時点の今の名義 `lineBy` を付ける（CHARACTER D3。名義を替える日の発言も、書いた時点の名義の声になる）。核の読取り `events` は `track`・`visibility` で絞れる。
- 利用者の操作（`game.act`。D9）は、出来事の記録を作らず、操作の列 `opLog` に `{ op: 'act', id, args, date, step }` を残す。
- 活動終了・観察終了で無効になった予定と選択待ち、予定の日に条件が成り立たなかった出来事と選択は、取り消しとして `state.decisions` に記録する（`kind: 'choice'|'event'`、理由 `ineligible`・`no_month_left`・`run_end`。7.3）。

### D7: 計算の状態は RUNNING・CHOICE・EPILOGUE・RESULT とし、停止の理由と速度は核の停止の制御（session）が持つ

| 項目 | 内容 |
|---|---|
| 決めたこと | ゲーム（計算）の状態は `RUNNING`、`CHOICE`、`EPILOGUE`、`RESULT`。TITLE と SETUP は開始前の画面の状態で、計算の状態を持たない。PAUSED は停止の制御が「RUNNING かつ停止の理由が1つ以上」を表示用に返す名前。停止の制御（`src/core/session.js`）は、手動・非表示・選択待ち・終了・エラーの5つの理由を独立に持ち、どれか1つでも残れば進めない。時間は画面が渡す経過ミリ秒だけで数え、時計を読まない。 |
| 理由 | 2.1の7状態と2.3の停止の規則を、計算（再現が要る）と時間の扱い（画面の都合）に分けられる。停止の制御も純粋な関数なので、画面なしで試験できる。 |
| 検討した他の案 | 停止の理由を画面が持つ案: 2.3の独立の規則と月内進捗の計算が画面に入り、試験しにくい。PAUSED を計算の状態にする案: 速度や非表示で計算の状態が変わり、AT05（表示操作で結果が変わらない）を守りにくい。 |
| 決めた人・日付 | Claude（vtl-core）、2026-11-18。仕様2.1、2.3、2.4、6.3、18.2に基づく。 |

停止の制御:

- `createSession(game, { speed })`。`tick(経過ms)`: 停止の理由がなければ、経過ms×速度を有効時間として足す（1回の上限は `session.maxTickMs`。離席分を追いつかない）。次の境界までの所要時間に達したら `advance()` を呼ぶ（1回の `tick` で最大16回）。その呼出しで行った `advance()` の結果の配列（なければ空）を返す。`advance()` の例外は `tick` の中で受け止めてエラーの理由にし、画面へ投げない。所要時間は、期間の日ごとに `speed.msPerMonthAt1x ÷ その暦月の日数` を足したもの（6.3、P-17a）。次の境界の日は核の内部の関数で求め、画面には見せない（予定の日から先の出来事が分からないように。7.4）。
- `setManual(on)`: 手動の理由だけを変える。`setHidden(on)`: 非表示の理由だけを変え、戻ったときは他の理由がなければ自動で再開する。閲覧や「最新へ」は理由を変えない（画面の決まり）。選択待ちの理由は選択待ちの有無、終了の理由は EPILOGUE・RESULT、エラーの理由はエラーから決まる。
- `setSpeed(x)`: 0.5、1、2、4倍。次の境界までの残りの有効時間を保つ。停止・再開・速度の変更のたびに `generation` を増やし、古い呼出しを画面が見分けられるようにする（2.3）。
- `monthProgress()`: 今の暦月の有効時間の割合（0〜1、読取り専用。6.3）。範囲は暦月の初日から翌月の初日で、月の途中で始めた人生は開始日の位置から始まり、月の境で0に戻る。
- 読取り: `speeds`（選べる速度の一覧）、`speed`（今の速度）、`reasons()`（5つの理由の真偽）、`activeReasons()`（今立っている理由の名前の一覧、`manual`・`hidden`・`choice`・`end`・`error` の順）、`isRunning()`、`displayState()`（`RUNNING`・`PAUSED`・`CHOICE`・`EPILOGUE`・`RESULT`、エラーなら `ERROR`）、`errorText`（エラーの開発用の文）、`generation`。`generation` は、停止・再開・速度の変更のほか、選択の出現と回答、終わり、エラーのように停止の制御の外で理由の組が変わったときも、次に読んだ時点で増える。`tick` は正の数だけを数え、`Infinity` は上限（`session.maxTickMs`）、`NaN`・0・負の数は0として数える。
- 利用者の操作（`game.act`。D9）は tick と tick の間（画面の1つのフレームの処理の外）で呼ぶ。計算は1本の流れで、tick の途中に割り込まない。`act` の後の tick は、次の境界をその時点の予定から求め直し、貯めた有効時間はそのまま使う。`act` は停止の理由を変えないので generation を増やさない。おまかせの決定は選択待ちを残さないので、選択待ちの理由を立てない（入り切りの操作も停止の理由を変えない。OMAKASE D2、D5）。
- 停止の理由（手動・非表示）と速度は保存しない。読込みの後は停止の理由なしで始まり、選択待ちがあれば選択待ちの理由が戻る。

終了の条件（2.4、15.3、15.4）:

| きっかけ | 理由 | 流れ |
|---|---|---|
| 最終の活動終了を選び、転生しない（生活の選択の効果が `ctx.end('final_end')` を呼ぶ） | `final_end` | 後日談（`kind: 'afterword'`）→ EPILOGUE → RESULT |
| `endDate` に到達 | `period_limit` | 観察終了時の生活の描写（`kind: 'snapshot'`、「まだ活動中」）→ EPILOGUE → RESULT |
| 利用者が観察を終える（`endObservation()`。選択待ちでもよい） | `observer_end` | 同上（`snapshot`） |

- 終了の時点では、進行中の週を `partial` で確定し、開いている月を観察した範囲に縮めて閉じ（D4）、予定と選択待ちを取り消して記録し、台帳の確保（取りやめた制作などの分）をすべて使える額に戻す。月初に払った額は戻さない。名義を卒業扱いにしない（`period_limit`・`observer_end` は名義の状態を変えない。AT16）。
- EPILOGUE の中身は生活の `epilogue.build` が作る EpilogueRecord（根拠の記録idと、後日談として足した内容を分けて持つ。15.3）。生活が未登録なら核は文章のない最小の記録を作る。観察終了時の描写にも同じ EPILOGUE の状態を使い、`kind` で区別する（2.4の「短い生活スナップショットを経てRESULTへ」を同じ画面の流れで扱うため）。
- `finishEpilogue()` で `summary` の各節を作って RESULT にする。
- 転生などの後継の名義（D3）は終わりではない（観察は続き、後日談に進まない）。準備中に観察が終わったら、名義は準備中のまま終わり、核の節「名義の区間」に準備中の期間を書く。

### D8: 乱数はシードと「領域・用途・キー」の組から決め、計算は時計と環境に依存する関数を使わない

| 項目 | 内容 |
|---|---|
| 決めたこと | シードは32ビットの整数3つ（人物 `person`、Vの設定 `v`、世界と偶然 `world`。33.5、18.6）。画面が乱数で1つの元の値を作り、核の `seedsFromMaster` が3つを導く。乱数の値は、シードと「領域・用途・キー」の文字列のハッシュ（32ビットの整数ハッシュ）から作る。同じキーで複数回引くときは、そのハッシュから作る小さな順番の生成器（sfc32）を使う。人物の生成は人物シード、Vの設定はVシード、進行中の全領域は世界シードを使う。`ctx.rng` は登録した領域の名前を自動でキーの先頭に付ける。表示の装飾（代表コメントの選び方など）は別の表示用の乱数を表示用の読取りにだけ渡し、計算からは使えない。 |
| 理由 | キーで決まる乱数は引いた順番に依存しないので、ある領域が抽選を増やしても別の領域の結果がずれない（18.1）。乱数の内部状態を保存しなくてよく、保存・読込みの後や期間の分け方が変わっても同じ値になる。7.3の「乱数キーを保存」は、日付と対象idから同じキーが作れることで満たす。 |
| 検討した他の案 | 1本の乱数列を全体で使う案: 抽選の追加・順番の変更で全領域がずれる。領域ごとの順番の乱数列を保存する案: 期間の分け方（月初の分割、選択の日）で引く回数が変わると結果が変わる。 |
| 決めた人・日付 | Claude（vtl-core）、2026-11-18。仕様18.1、18.3、18.6、7.3、33.5に基づく。 |

- キーの例: `activity|discovery|rl0012|<日番号>`、`life|monthly|life.job.busy|m12`（月ごとの抽選。D6）、`person|age`、`core|omakase|<decisionId>`（おまかせの引き。OMAKASE D3）。
- 引き直しの回数で作り直したシード `rolledSeed(seed, roll)`（`roll` が0ならそのまま、1以上ならシードと回数のハッシュ）。人物のVの設定のランダム変更と、年代のモデルの方式の引き直しが同じ関数を使う（CHARACTER D5）。日ごとの確率（P-22の発見の機会など）は日番号をキーにするので、境界の数に依存しない（P-22の「分割境界の数には依存しない」）。
- 同じseedと同じ操作の列（`opLog`）から、同じ週の記録・台帳・出来事・後日談になる（AT14）。表示速度、停止、表示用の読取りの呼出しは結果を変えない（AT05）。
- 環境による差をなくすため、`src/` では次を使わない（核の試験 `test/core/rules.test.js` がソースを検査する）: `Math.random`、`Date`、`performance`、`setTimeout`／`setInterval`、通信（`fetch`、`XMLHttpRequest`、`WebSocket`）、保存領域（`localStorage` 等）、`document`／`window`、`process`、`require`、`node:` の import、`eval`、`new Function`、`Intl`、`toLocale…`、エンジンにより最後の桁が変わり得る `Math.exp`／`log`／`pow`／三角関数など、べき乗演算子 `**`。指数・対数・べき乗は核の `detmath.js`（四則演算だけで作る決定的な版）を使う。`Math.sqrt`、`floor`、`round`、`min`、`max`、`abs` は使ってよい。名前の禁止は文字列の中の語には当てない（例: 人物の値 `'self'` は使える。`node:` の import は文字列で見る）。
- オブジェクトのキーの順は挿入順で決まるので、計算は決まった順で挿入する。並べ替えには全順序の比較関数を渡す。保存と読込みはキーの並びを保つが、結果がオブジェクトのキーの並びに依存しないように、順番が意味を持つものは配列で持つ。

### D9: 画面は `src/api.js` だけを使い、計算への書込みは決まった操作だけにする

| 項目 | 内容 |
|---|---|
| 決めたこと | 公開の操作は下の表のとおり。画面は `src/api.js` 以外の `src/` を import しない（核の試験が `ui/` の import を検査する）。表示用の読取りは凍結した値か写しを返し、画面から状態を変えられない。調整値は画面が `params/*.json` を読み込んで渡す（`src/` はファイルを読まない）。文章は領域の `text` が作った日本語を読取りが返す。 |
| 理由 | 18.2の表示とアプリ制御の分離、18.4の「UIなしで多数の人生を実行できる」を満たす。画面の領域は核の操作の表だけを見て並行して作れる。 |
| 検討した他の案 | 画面が状態を直接読む案: 状態の形を変えるたびに画面が壊れ、未確定の値を見せる恐れがある（7.4）。調整値を `src/` が import する案: JSONのimportの書き方がブラウザとNodeの版に左右され、計算がファイルの読込みに依存する。 |
| 決めた人・日付 | Claude（vtl-core）、2026-11-18。仕様18.2、18.4、7.4に基づく。v0.2.0 の操作は ERA D10、DREAM D5 と全体構成の変更2・8、CHARACTER D5〜D7 に基づく。おまかせの操作と読取りは OMAKASE D2、D6（v0.3.0）に基づく。 |

| 操作（`src/api.js`） | 内容と仕様の論理操作（18.2） |
|---|---|
| `PARAM_FILES` | 計算用の調整値のファイル名（core、person、era、activity、life、dream、expression）。画面の `ui.json` は画面が自分で読み、計算には渡さない |
| `seedsFromMaster(n)` | 元の値から3つのシード |
| `quickStart({ params, seeds, choices })` | 開始設定 `{ seeds, person, runSetup, provenance, world }`。核が人物の `setup.quickStart({ params: 人物の調整値, seeds, choices })`（世界の項目を除いた `choices`）の後に、年代の `worldSetup.build` を、Vシードを `rolledSeed(seeds.v, choices.roll)` にし、固定した `world.avatar.mode` を `overrides.avatarMode` にして呼ぶ。`choices` を省けば QS1。quickStart |
| `describeSetup({ params, setup })` | 確認カード・人物ダイジェスト用の表示（人物の `setup.describe` に、年代の `worldSetup.describe` の結果を `world` として足す） |
| `setupView(name, { params })` | ゲームを作る前の読取り（`setupView` の差込口。例 `dream.candidates`）。凍結した写し |
| `setupOptions`、`rerollSetup`、`pickSetupItem`、`checkSetup`、`encodeSetupSeed`、`decodeSetupSeed` | 開始前の設定の項目（人物の `options` に年代の `options` を足す）、Vの設定のランダム変更（`locks` は画面が持つロック）、項目ごとの変更、開始前の確認、たねコードの書出しと読込み（`nameStatus` は画面が名前の台帳から作る id→状態の表）。変更は新しい開始設定を返し、世界の部分も作り直す。たねコードの生成器の印は核が作る（人物と年代の領域の版と、`params/person.json`・`params/era.json` の値の正規化JSONのハッシュの19ビット）。rerollSetup、setSetupLock、encodeSetupSeed、decodeSetupSeed |
| `startRun({ params, setup })` | ゲームを作る。createRun。画面に渡すのは窓口（下の注） |
| `game.advance()` | 次の境界まで進む。advanceToBoundary |
| `game.choose(decisionId, optionId)` | 回答。resolveDecision |
| `game.endObservation()`、`game.finishEpilogue()` | 観察の終了、後日談から結果へ。buildEpilogue、buildSummary は核が内部で呼ぶ |
| `game.act(id, args)` | 利用者の操作（RUNNING・CHOICE の間。差込口 `operation`）。定義がなければ `NO_SUCH_OPERATION`、今の状態が `states` にないか `args` が JSON でない・大きすぎる（`limits.textLength` の10倍）なら `NOT_ALLOWED`、`check` が返した符号ならその符号の `RefusedError` を、状態を変える前に投げる（ゲームは止めない）。`check` は状態の凍結した写しを読むだけで、`check` か `apply` の中の例外は、ほかの処理と同じくゲームを止める（D5）。通れば `run.date` の日の窓（`ctx.end` と後継の名義は使えない）で `apply` を呼び、操作の列に残し、全部の検査をして `{ status, saveHint: true }` を返す |
| `game.alternateEraSetup({ startYear })` | 結果の状態のときだけ。同じ人を別の年で始める開始設定（人物の `relocate` と年代の `worldSetup.build`（`base` は元の世界）、`link`）を返す。画面はこれを `startRun` に渡す。結果でなければ `NOT_RESULT`、同じ年なら `BAD_YEAR`、人物が `relocate` を登録していなければ `NOT_AVAILABLE`。createAlternateEraRun |
| `game.status`、`game.error`、`game.view(name, args)`、`game.views()` | 状態、エラーの開発用の文（なければ `null`）、読取り（核の読取りは下の表）。領域の読取り: `person.*`、`activity.*`（作品カード、代表コメント等）、`life.*`（二つの生活等） |
| `game.save()` | 保存の文字列。エラーの状態のゲームは `RefusedError`（`BROKEN`）。読込みと同じ検査（D10）を通らない状態は保存せず、`RefusedError`（`INVALID_STATE`）を投げてゲームを止める。saveRun |
| `loadGame({ params, text })` | `{ ok: true, game }` か `{ ok: false, reason, detail }`。例外は投げない。loadRun |
| `createSession(game, { speed })` | D7の停止の制御。`startRun`・`loadGame` が返した窓口だけを受け付ける |
| `game.act('core.omakase', { on })` | 重大な選択のおまかせの入り切り（核が持つ利用者の操作。RUNNING・CHOICE の間）。今と同じ値なら `NO_CHANGE`、引数が `{ on: 真偽 }` でなければ `BAD_ARGS`。入れる前に来ていた選択待ちは決めない（OMAKASE D2） |
| `RefusedError`、`LOAD_REASONS`、`PAUSE_REASONS` | 利用者の操作の拒否（`code`）、読込みの拒否の理由の一覧、停止の理由の一覧 |

核の読取り（画面の設計 UI.md の「核と他の領域に求めること」の形。日付は `YYYY-MM-DD`）:

| 名前（引数） | 返すもの |
|---|---|
| `header` | 日付、日番号、暦月、週、経過月、経過日数、開始と終わりの日、実年齢、計算の状態、今の名義（id、テストID、状態、liveMode、形式、由来、デビューの日、チャンネル）、名義の数、登録者数（準備中でチャンネルがなければ null） |
| `weeks({ channelId, fromIndex, toIndex })` | `{ channelId, label, openedDate, closedDate, rows }`。`channelId` を省けば今の名義のチャンネル（準備中なら最後に開いたチャンネル）。行は weekIndex、startDate、endDate（週の最後の日を含む表示用の日）、partial、subscribers（S）、subscribersStart、newSubscribers（G）、unsubscribers（U）、averageConcurrent（C。配信なしは null）、specialPeakConcurrent（なければ null）、videoViews、liveChatCount、workCommentCount、eventIds |
| `currentWeek({ channelId })` | 進行中の週の確定した期間の分を同じ行の形で（なければ null） |
| `events({ track, visibility, beforeId, afterId, limit })` | 新しい順。行は id、date、day、weekIndex、category、track、visibility、area、defId、text、releaseId（対象の最初の公開物id）、targetIds、optionId と optionText（選んだ選択肢の文）、decidedBy（選択の記録なら `player`・`omakase`、ほかは null）と because（おまかせの理由の文の並び）、supportCard、lineNo と line（発言の番号と一言。記録の日に今の名義だった名義の声で、文の領域の `line` が作る。語尾 `ending` は `lineNo` を `lines.catchphraseEvery` で割った余りが1で声に口癖があれば口癖の `kind`、それ以外は声の `style`。声がなければ null） |
| `personas` | 全部の名義を作った順に: id、テストID、状態と表示名、チャンネル、由来と表示名、前の名義、作った日、デビューの日（まだなら null）、予定のデビューの日、終わりの日、形式、liveMode |
| `pending` | decisionId、choiceId、date、title、situation（文か null）、facts（文の列）、options（id、label、facts）、supportCard、omakaseNote（おまかせが入っているのに止まった理由の文: 対象外、入れる前に来た選択、決めきれない。切ってあれば null） |
| `omakase` | on、since（入れた日 `YYYY-MM-DD` か null）、decided（おまかせで決めた数） |
| `epilogue` | kind、reason、date、cards（id、when、text） |
| `summary` | `{ sections: [{ id, area, title, blocks }] }`（D2の節の形を文にしたもの） |
| `skills` | axes（8軸のidの順）、current、debut（軸のidをキーにした値） |
| `money` | cash（今の資金）、reserved、available、recentMonths（閉じた直近12か月の合計） |
| `ledger({ ym })` | その暦月の台帳の記録 |
| `meta` | runId、versions、end、stepCount、link（別年代の人生のつながり。なければ null）、startYear |

- 窓口（`src/core/facade.js`）: 画面に渡すゲームは凍結した窓口で、`status`、`error`、`advance`、`choose`、`endObservation`、`finishEpilogue`、`act`、`alternateEraSetup`、`view`、`views`、`save` だけを持つ。状態そのもの（`state`）、次の境界の日、登録の表、調整値は見せない（D7、7.4）。試験は核の関数（`test/helpers`）から中のゲームを使う。`quickStart` は人物の結果に、渡したシードを必ず入れて返す（人物の領域は `seeds` を返さなくてよい）。
- 読取りの引数は検査し、違えば `RangeError`（知らないチャンネル、整数でない番号、1未満の `limit`、`track`・`visibility` の知らない値、文字列でない id）。領域の読取りが JSON でない値（`NaN`、`Infinity`、`undefined`）を返したら `TypeError`（黙って `null` に変えない）。出来事の `releaseId` は、対象のうち器に実際にある最初の公開物の id。
- 18.2の論理操作のうち、夢の操作（setDream、holdDream）は領域の `operation` と `game.act`、recordAchievements は夢の領域の処理で行う。人生の位置の計算（computeLifePosition）は人生の位置の作業が `src/api.js` に足す。RP・公開表現・印象は公開表現の領域が持ち、見せたいキャラの見直しは領域の `operation`（`expression.style.review`）と `game.act`、印象と反応は `game.view` の領域の読取りで行う（EXPRESSION.md）。おまかせは上の表の `game.act('core.omakase')` と読取り（OMAKASE.md）。方針の変更（queuePolicyChange）は、範囲に入れる領域が出たときに「次の月初の計画で反映する」形で核に足す（4.4）。

### D10: 保存は版付きの1つのJSON文字列とし、版が1つでも違えば読み込まない

| 項目 | 内容 |
|---|---|
| 決めたこと | 保存の形は `{ kind: 'vtuber-life-save', saveFormat, game, versions, paramsHash, checksum, state }`。`saveFormat` は核の整数、`game` はゲームの版（v0.1.0 なら `0.1.0`）、`versions` は核と各領域の `version`、`paramsHash` は全調整値の正規化JSONのハッシュ、`checksum` は `state` の正規化JSONのハッシュ。読込みは、JSONとして解釈し（コードとして実行しない）、`kind`・`saveFormat`・`game`・`versions`・`paramsHash` が今のものと完全に一致し、`checksum` が合い、核と各領域の検査（17.4）を通ったときだけゲームを作る。どれかが違えば理由を返して何も作らない。古い保存の移行・変換・二重の形は作らない。 |
| 理由 | 利用者の決まり（2026-11-15、古い版は移行しない）を最も単純に守れる。調整値や計算が変わった保存を続けて動かすと、同じ版での再現（18.1）の約束が保てない。ハッシュで比べるので、版の上げ忘れでも違いを見落とさない。 |
| 検討した他の案 | 保存形式の版だけを比べ、計算と調整値の違いは知らせて続ける案: 違う規則で途中から進む人生ができ、再現の試験の意味が曖昧になる。操作の列だけを保存して読込みで再計算する案: 版が変わると再計算の結果も変わり、読込みが重くなる。 |
| 決めた人・日付 | Claude（vtl-core）、2026-11-18。仕様17.2〜17.4、AT19、利用者の決まり（2026-11-15）に基づく。v0.2.0 の保存の形の版（2）と検査は3つの設計の全体構成の変更に基づく。保存の形の版3とおまかせの検査は OMAKASE D7（v0.3.0）に基づく。 |

- 保存と読込みは同じ検査（`checkState` = 下の形の検査 + 各領域の `slice.validate`）を使う。どの境界・回答の後に書いた保存も読み込める（試験で毎境界の保存を読み込んで確かめる）。`loadGame` は例外を投げず、形の壊れた保存（配列でない欄、入れ子の壊れ、領域の検査の例外）は `invalid_state`、中の版の欄が読めないものは `corrupt` にする。
- 拒否の理由: `not_a_save`（JSONでない・種類が違う。保存の印を含むのに解釈できない文字列は `corrupt`）、`corrupt`（途中で切れた・checksumの不一致・中の版の食い違い）、`other_version`（`saveFormat`・ゲームの版・核と領域の版・調整値のハッシュのどれかの違い）、`invalid_state`（検査の失敗、領域の `slice.validate` の失敗を含む）。画面は日本語の文に直して示す。拒否したときは何も作らず、渡された文字列も変えない。保存→読込み→保存は同じ文字列になる。
- 今の版は `saveFormat` 3、ゲームの版 `0.3.0`。`saveFormat` は v0.3.0 で1度だけ上げ、先に入った核の作業が3にし、後の核の作業は3のまま形の検査を足す。
- 検査（17.4）: idの重複と参照先、数が有限で非負（人数・再生・金額）、整数であるべき値（円、人数）、日付が `[startDate, endDate]` にある、文字列の長さ、配列の数の上限（D11の `limits.*`）、週の番号がチャンネルごとに開いた日の週から連続し `S = 前週のS + G − U`、名義の欄（由来と前の名義の対応、前の名義は終わっている、終わっていない名義は1つまで、チャンネルを持つ名義は準備中でなく、準備中か準備中のまま終わった名義だけがチャンネルを持たない、作った日とデビューの日、観察の途中で準備中の名義のデビューの日が観察の中ならその核の予定 `debut` があり、予定 `debut` は準備中の名義を指す）、発言の番号（1以上で記録の順に増え、最後の番号が `run.lineCount`、発言を書いた名義 `lineBy` がある）、操作の列の `act` が登録済みの操作で、`args` が大きさの上限の中の JSON、台帳の `txId` が一意で、記入から計算した資金が `cash` と一致し、確保の合計が資金以下、文字列に制御文字がない、選択待ち・予定の定義が登録済み、計算の状態と終わり・選択待ち・進行中の週の有無が合う、後日談が終わりの理由と日に合う（走っている人生は持たない）、結果の節が D2 の形（結果の前は持たない）、閉じた月だけが合計を持つ、操作の列と選択の記録の形、おまかせ（`state.omakase` が操作の列の最後の入り切りと合う、回答の行の `by` と `step`、おまかせの回答はその `step` より小さい step の最後の入り切りが「入」、プレイヤーの回答は操作の列に同じ decisionId の回答がある、選択の記録の `by` と `because` の形と行数、選択待ちの `undecided` は true だけ。OMAKASE D7）。最上位と入れ子の欄が配列・オブジェクトであることを先に確かめ、違えば中を読まない。領域は自分の `areas.<id>` を `slice.validate` で検査する（読込みでも呼ぶ）。
- 版の上げ方: 状態の形（器・記録）を変えたら核の `saveFormat`、領域の状態の形や計算を変えたらその領域の `version` を上げる。調整値の違いは `paramsHash` が自動で拾う。
- 保存先（ブラウザの保存、ファイルの書出し・読込み）、壊れた保存で原本を上書きしないこと、保存の頻度は画面が持つ（17.2。画面の設計 UI D11）。保存の大きさを通しの試験で測って記録する（18.4）。仮の領域の180暦月の人生は約54万文字（work 3 の試験）、実際の3領域では0.65〜2.4MB（統括の試しの統合、5人生）。正規化JSONは場所の文字列を誤りのときだけ作り、JSONかどうかの検査（`checkJson`）は並べ替えずに行う。公開物は id の番号の位置で引く（数千件でも一定の手間）。

### D11: 調整値は領域ごとの `params/<領域>.json` に、値と由来と暫定の印を並べて置く

| 項目 | 内容 |
|---|---|
| 決めたこと | 形は `{ "schema": "vtl-params-1", "area": "<領域>", "entries": { "<点区切りの名前>": { "value": …, "from": "…", "class": "…", "provisional": true/false, "note": "…" } } }`。`value` は数・文字列・配列・表のどれでもよい。`from` は由来（仕様のパラメータ集の節と項目、例 `P-17a 自動送り`、`P-22 audience.subscribeRate`。仕様にない値は設計の節、例 `ARCHITECTURE D11`）。`class` は根拠区分（統計／推定／仮置き／ゲーム設定 など。パラメータ集0.2）。`provisional` は体験試験で変える暫定値なら `true`。核が全ファイルの形を検査し、`value` だけを入れ子の値にして各領域の `ctx.params` に渡す。 |
| 理由 | AGENTS.md の「使う値は設計で選び、由来を書いて置く」を、値ごとに機械で確かめられる。領域ごとのファイルなので並行して編集しても衝突しない。 |
| 検討した他の案 | 1つの params ファイルを全員で編集する案: 並行作業で衝突する。値と由来を別のファイルに分ける案: 片方だけ直す誤りが起きる。params.json を起動時に読む案: AGENTS.md が禁じている。 |
| 決めた人・日付 | Claude（vtl-core）、2026-11-18。AGENTS.md、仕様付録H、パラメータ集0.1〜0.3に基づく。 |

- 写すのは計算に使う値だけにし、調査用の列（実在の人物名の「公開例」「確認できた範囲」、出典の本文）は写さない（AT89）。候補一覧から写すときは、id と計算に使う列だけにする。
- 値を2つの領域が使う場合は、計算する側の領域のファイルに置き、もう一方には `ctx.period` か器を通して結果を渡す（例: P-22の `time` のうち休養・生活の時間は生活、疲労は活動）。
- 核の調整値（`params/core.json`）の初期値:

| 名前 | 値 | 由来・区分 |
|---|---|---|
| `run.periodMonths` | 180 | P-17a 観察期間・仮置き（暫定） |
| `speed.msPerMonthAt1x` | 20000 | P-17a 自動送り「平均約20秒／月」・仮置き（暫定） |
| `speed.multipliers` | [0.5, 1, 2, 4] | P-17a 自動送り・仮置き |
| `session.maxTickMs` | 250 | 設計（D7）・ゲーム設定。離席分を追いつかない上限 |
| `choices.maxMajorPerMonth` | 1 | 仕様7.3「1件程度」・仮置き（暫定） |
| `limits.weeks`、`limits.events`、`limits.releases`、`limits.textLength` | 800、20000、5000、400 | 設計（D10の検査）・ゲーム設定。180暦月の週は最大783 |
| `lines.catchphraseEvery` | 3 | P-17b 口癖の出現（連続3枚で最大1回）、CHARACTER D3・仮置き（暫定）。1以上の整数でなければ調整値の読込みで拒む |
| `omakase.leanMax`、`omakase.reasonMin`、`omakase.reasonAxes`、`omakase.distanceReason`、`omakase.becauseMax` | 0.6、0.15、2、1.2、3 | OMAKASE D3・ゲーム設定（暫定）。気質の軸1つの強さの上限、理由の行に出す寄与の下限と軸の数、距離感を理由に出す倍率の下限、1つの決定の理由の行の上限。範囲の外なら調整値の読込みで拒む |

### D12: 試験は `node --test` で、ATを領域ごとに受け持ち、画面なしの人生の通し試験に時間の上限を置く

| 項目 | 内容 |
|---|---|
| 決めたこと | 試験は repo の直下で `node --test`。ファイルは `test/<持ち主>/*.test.js`。仕様のATに対応する試験は名前を `ATnn: …` で始める（ATの一部だけを確かめるときは `ATnn（一部）: …`）。それ以外は `<領域>: …`。下の表で、v0.1.0の範囲に入るATを1つの領域に割り当てる。核は共通の補助（`test/helpers/`）を用意する。画面なしの通し試験は、動画だけの人生と配信の人生を最後（RESULT）まで動かし、1つの人生を10秒以内（目標2秒）に終える。 |
| 理由 | AGENTS.md の決まり（AT番号、実装していないATを合格と言わない）を、並行作業で取りこぼさず重ねない形にする。時間の上限は18.4の「UIなしで多数の人生を実行できる」と、調整用の一括試行（20.3）の前提。 |
| 検討した他の案 | ATごとに複数の領域が試験を書く案: 同じATの合否の判断が分かれる。通し試験を各領域が書く案: 全領域がそろうまで通らず、誰の作業かが曖昧になる（核の統合の作業にまとめる）。 |
| 決めた人・日付 | Claude（vtl-core）、2026-11-18。AGENTS.md、仕様21.2、22章、v0.1.0の範囲（利用者、2026-11-18）に基づく。v0.2.0 の割り当ては ERA D16、DREAM D18、CHARACTER D13 に基づく。v0.3.0 の割り当ては OMAKASE D10 と EXPRESSION D15 に基づく。 |

共通の補助（核が作る）: `loadParams()`（`params/*.json` を読む）、`makeGame({ seed, areas, setup })`（実際の領域か、試験用の仮の領域で作る）、`runToEnd(game, answer)`（回答の決まりを渡して最後まで進める）、`stateHash(state)`、`withPeriodSlot(欄, 値か関数)`（D2の受け渡し欄に値を入れる仮の領域を返す）、回答の決まり `answerKeyed(seed)`（選択ごとに決まった乱数で選ぶ）・`answerWith(表)`・`answerFirst`、`replayOps({ setup, opLog })`（開始設定と操作の列からやり直す。AT14）、核の試験用の仮の領域（`test/helpers/stubAreas.js`）。

v0.1.0のATの割り当て:

| 持ち主 | AT |
|---|---|
| 核 | AT03、AT04、AT05、AT06、AT07、AT08（一部: 名義・観察の終了後を0で埋めない。転生は範囲外）、AT14、AT15、AT16、AT17（ソースの検査: 通信・ログイン・外部AIを使わない）、AT19、AT22、AT23、AT33（ソースと調整値にMBTIがない） |
| 核（統合） | AT20（低い知名度・兼業・休止後の縮小の固定シード）、AT26（一度も配信しない人生の完走）、AT72（一部: 休止と仕事の変更の前後で基本気質の値とハッシュが変わらない）、AT75（自然体の初期値のまま、性格の入力なしに完走）、AT91（画面なしで、入力なしの開始から完走） |
| 人物 | AT01、AT02、AT11（一部: 形式の解禁と初期所属の年の条件。事務所の年表は段階C）、AT72（一部: 生成と凍結とハッシュ。休止・仕事の変更の前後は核（統合）、転生は範囲外）、AT87、AT88（一部: 年代の置換を除く）、AT89、AT93（一部: QS1だけ）、AT94、AT101、AT114、AT130、AT131、AT136（一部: 旧保存を除く）、AT137、AT138、AT139 |
| 活動 | AT09、AT25、AT27、AT28、AT30、AT31、AT39、AT145 |
| 生活 | AT10、AT34、AT35（一部: 最終の活動終了。転生は範囲外）、AT36、AT140、AT141、AT142、AT143、AT144、AT147 |
| 画面 | AT21、AT24、AT32、AT92（一部: 自動で閉じる確認カード。止めた後のQS2は範囲外）、AT96、AT127 |

- AT24の本文が参照する `docs/DECISIONS.md` のAT24-a〜fは、この repo にない（v3の試作の文書）。v0.1.0では、AT24を22.2の本文と2.3・6.3の規則で確かめる。停止の理由の独立、非表示からの自動再開、月内進捗が有効時間だけ進むことは核の停止の制御の試験（`AT24（一部）`）、追従・「最新へ」・閲覧中の位置の保持は画面の試験で確かめる。
- AT72 だけは、統括の判断（2026-11-18、領域の設計の照合の後）で2つに分けて受け持つ: 基本気質の生成・凍結・ハッシュは人物、休止と仕事の変更の前後で変わらないことは核（統合）。どちらの試験も `AT72（一部）` と名乗る。
v0.2.0 のATの割り当て（正は各設計の表。ここは持ち主ごとの一覧）:

| 持ち主 | AT |
|---|---|
| 核 | AT08（一部: 後継のチャンネルを区別し0で埋めない。仮の領域）、AT12（一部）・AT13（一部）（別年代の開始設定。仮の領域）、AT14（一部: `act` を含む操作の列）、AT108（一部: 発言の番号と語尾の型） |
| 核（統合） | AT08、AT12、AT72（一部: 転生の前後）、AT146（年代と転生の通しの人生。ERA）、AT66、AT70（夢の一括の測定。DREAM）、AT14（一部: 仲間・活動の機会・重い出来事を含む人生の再現と保存・読込み。CONTENT） |
| 年代 | AT11（一部: 所属）、AT13（一部: 置換の記録）、AT29（一部: 出来事）、AT37、AT38 |
| 人物 | AT12（一部）、AT13（一部）、AT88（一部: 別年代の置換）、AT146（ERA）、AT93、AT94、AT95、AT96（一部）、AT97（一部）、AT98（一部）、AT99、AT100、AT107（一部）、AT108（一部）、AT111（一部）、AT127（一部）、AT128、AT131、AT132（一部）、AT133（一部）、AT138（CHARACTER） |
| 活動 | AT11（一部: 解禁前の形式）、AT29（一部: 動画の公開でデビュー。ERA）、AT105、AT107、AT108、AT109（一部）、AT110（一部）、AT111、AT112、AT129、AT132（一部。CHARACTER）、AT62〜AT65、AT47（一部。DREAM）、AT79（一部: 切り抜きの元。CONTENT） |
| 生活 | AT12（一部: 転生で保つもの）、AT35（転生の分岐。ERA）、AT116、AT135、AT36（一部: 後日談の仲間のカード。CONTENT） |
| 夢 | AT41〜AT46、AT47（一部）、AT48〜AT58、AT59（一部）、AT60（一部）、AT67、AT68、AT69（一部。DREAM） |
| 人生の位置 | AT118〜AT125（CHARACTER） |
| 画面 | AT13（一部: 置換の表示）、AT40（一部: 別の版の人生と比べない。ERA）、AT92、AT96〜AT98（一部）、AT121〜AT125（一部）、AT127（一部）、AT133（一部。CHARACTER）、AT42（一部）、AT51（一部。DREAM）、AT18（一部: 共有の文は画像を使わない。CONTENT） |

v0.3.0 のATの割り当て（正は各設計の表。ここは持ち主ごとの一覧）:

| 持ち主 | AT |
|---|---|
| 核 | AT103（一部: おまかせの仕組み。仮の領域）、AT104（一部: 仮の領域での一致）、AT14（一部: 入り切りを含む操作の列のやり直しと、おまかせが入ったままの保存と読込み）（OMAKASE） |
| 核（統合） | AT103、AT104、AT106（一部）、AT14（一部）とおまかせの止まる回数の測定（OMAKASE）、AT72（一部: 見直しと転生の前後）、AT73、AT74、AT75、AT78、AT79、AT80、AT90、AT14（一部: 見直しを含む操作の列と、保留中の見直しのある保存と読込み）、AT104（一部: 実際の人生での見直しのおまかせ）と表現の出来事の測定（EXPRESSION） |
| 人物 | AT73（一部: 別年代の開始設定が初期の見せ方を写す）、AT75（一部: QS1 は自然体）、見せたいキャラの選択・ランダム変更・ロック・たねコード・検査（EXPRESSION） |
| 活動 | AT106（一部: 調整値の候補 id、設定を生かした企画の効果）（OMAKASE）、AT81、AT82（一部: コメントの呼び名）、AT85（一部: コメントの読取り）（EXPRESSION） |
| 画面 | AT103（一部: 切替えと記録の表示）（OMAKASE）、AT73（一部: 比較の画面の条件の差）、AT85（一部: 反応の表示）、AT90（一部: レーダーが8軸のまま）、語の言い換え（EXPRESSION） |
| 公開表現 | AT74（一部）、AT76、AT77、AT78（一部）、AT79（一部）、AT80（一部）、AT82（一部）、AT83、AT84（一部）、AT85（一部）、AT104（一部: 見直しのおまかせ）、AT109（一部）、AT110（一部）（EXPRESSION） |

- 範囲外（試験しない）: AT18（AI画像を持たない。共有の文に画像を使わないことだけを画面が確かめる）、AT61、AT71（古い版の保存は読まない（D10）ので旧保存の夢の移行は起きない）、AT86（古い版の保存は読まない。D10）、AT102（開始後のキャラ設定の変更）、AT113、AT115、AT117（段階Dの追加候補）、AT126（v0.4の保存）、AT134（仕様の文書どうしの照合で、ゲームの試験ではない）。
- 画面なしの通し試験（核の統合の作業、`test/integration/lives.test.js`、補助 `test/integration/support.js`）: 実際の人物・活動・生活で、QS1の開始設定（`quickStartWith`）から結果まで動かす。人物は開始設定の条件で seed を1から順に調べて選ぶ（動画で liveMode が off の最初の seed、配信の最初の seed、会社員か交代勤務の最初の seed）。回答の決まりは「いつも最初の選択肢」にしない（全員が休止と上京に進むため）。選択ごとに決まった乱数で選ぶ `answerKeyed` と、固定の方針 `videoOnly`（配信を始めず形式を変えない、活動を終えない、休止から戻る）・`keepGoing`（活動を終えない、休止から戻る）・`takeRest`（休養の相談では休む）・`careers`（事務所に入り、オーディションに応募し、独立し、解散の後は別の名義で始め直す）・`reborn`（活動の区切りでは別の名義で始め直す）を使い、書いていない選択は `answerKeyed` に任せる（方針の値が配列なら、出ている最初の選択肢）。休止・仕事の変更・低い知名度の人生は、固定の seed の並びから条件に合う最初の人生を使う。確かめること: AT26（動画の人生の同接が全週 `null`、liveMode が変わらない、作品コメントは出る）、配信の人生で配信した週にだけ同接が出る、AT03（止まるのは重大選択だけ）、AT91（画面の入口と停止の制御だけで結果まで進み、普通の繰り返しと同じ保存の文字列になる）、AT75、AT14（`opLog` からのやり直しと、選択待ち・週の途中での保存と読込みの後の続きが同じ）、AT20、AT72（一部）、1人生の時間・保存の大きさ・最大の保存の読込みの時間・重大選択の数を出力する。
- 年代の通し試験（`test/integration/era.test.js`。補助 `alternateLife`・`runSetup`）: 同じ人物を2017年と2024年に置いた2つの人生（人物の固定の値・Vの設定・能力の初期値・事務所の年表が同じ、置換の記録、元の人生の id。AT12（一部）、AT146）、転生の人生（名義ごとのチャンネル、終わった名義の後ろを0で埋めない、転生の前後で基本気質が同じ。AT08、AT72（一部））、合格・独立・解散で名義が替わる人生（方針 `careers`）、名義の交代の後の準備中とデビューの後の途中での保存と読込みの後の続きが同じこと、核の世界の値の覚え書き（D2 の `world`）が覚えずに作った値と同じこと。
- おまかせの通し試験（`test/integration/omakase.test.js`。補助 `runOmakaseLife`。OMAKASE D10）: 実際の領域で、開始の直後（最初の `advance()` の前）におまかせを入れた人生が止まったのは OMAKASE D1 の「止まる」選択と決めきれない選択だけで、決めたのは「おまかせ」の選択だけ（登録された重大な選択がどれも D1 の表のどちらかにあることも確かめる。AT103）、おまかせの人生と、その決定と同じ選択肢を答えた人生が、決めた人・理由・おまかせの状態・操作の列のほかで一致すること（AT104）、種族と一人称（自由入力を含む）だけを変えた2つの人生で、設定にちなむ企画・設定上の誕生日・ファンアートの記録の日と相手、仲間の親しさが同じこと（AT106（一部））、おまかせの人生の操作の列からのやり直しと、入ったままの保存と読込みの後の続きが同じこと（AT14（一部））。公開表現の見直し（EXPRESSION D10）が勧められる見せ方で始めた人生では、おまかせの決めた転換期の選択の後に公開表現が決めた見直しを、同じ答えの人生が操作 `expression.style.review` で写し、両方の人生が一致することも確かめる（AT104）。一括の測定のおまかせの試験（OMAKASE D9。同じ seed の並び、止まった選択だけに `answerKeyed`）の実測（100人生、公開表現の作業3の後）: 一周で止まった回数は、おまかせを切った人生で平均11.41回（10%点6・中央12・90%点16。重い出来事5.12回、そのほか6.29回）、開始の直後に入れた人生で平均7.57回（10%点4・中央8・90%点11。重い出来事5.57回、そのほか2.00回）。入れた人生でおまかせが決めたのは1人生あたり4.77回（配信を始めるか1.49、形式の見直し1.14、休止明け0.55、休養0.30、資金不足0.22、歌の企画0.22、事務所からの声0.19、最初の仕事0.18、公演の企画0.16、声の企画0.14、アニメの企画0.12、育児休業からの復帰0.06）で、重みの合計が0で止まった選択はなかった。入れた人生で止まったのは、体調2.29、誹謗中傷1.96、つきまとい0.86、話題の重い局面0.46、上京0.38、告白0.30、将来0.22、関係の危機0.21、オーディション0.21、子どもの希望0.20、活動の区切り0.19、解散の後0.12、独立0.10、専業0.07（1人生あたり）。おまかせが選ぶ道で後の出来事が変わるので、重い出来事の回数も入れた人生で少し多い（5.12回から5.57回）。
- 公開表現の通し試験（`test/integration/expression.test.js`。EXPRESSION D15）: 見せ方だけを変えた人生で、週の記録・台帳・能力・資格・仕事（生活の状態）・気質・夢の到達の日と重大な選択が一致すること（AT74）、自然体（QS1）のまま入力なしに完走し、素の言い回しや負担の記録が出ないこと（AT75）、見直しと転生の前後で基本気質の値とハッシュが変わらず、別年代の人生が最初の見せ方を写すこと（AT72（一部）、AT73）、公開表現が止めるのは話題化の重い局面だけで、表現の出来事は止まらないこと（AT78）、動画だけの人生で作品の公開から印象が変わり liveMode が off のままで、印象と反応が公開の記録だけから作られること（AT79、AT80）、週グラフ・8軸の能力・夢の未設定・後日談がそのままで、公開表現のソースが通信・時計・外の乱数を使わないこと（AT90）、見直しの操作を含む操作の列からのやり直しと、保留中の見直しのある保存と読込みの後の続きが同じこと（AT14（一部））。おまかせが決めた見直しとの一致（AT104（一部））はおまかせの通し試験が確かめる。一括の測定の6つ目の試験（公開表現）は、同じ seed の並びで、QS1（自然体）の人生と、見せたいキャラをランダム変更（見た目と活動方針を残して1回の引き直し）で引いた人生を、おまかせを切ったまま・開始の直後に入れて動かす（止まった選択は `answerKeyed`、見直しは補助 `reviewKeyed`: 勧めているときは選べる見直しから一様に、勧めていないときは1割だけ既定でない見直しを選ぶ）。実測（100人生、引いた見せ方の人生のうち自然体41）: 一周で止まった回数は、QS1 と引いた見せ方の人生で同じで、おまかせを切った人生で平均11.41回（話題化の重い局面0.42、生活の重い出来事4.70、そのほか6.29）、開始の直後に入れた人生で平均7.57回（話題化の重い局面0.46、生活の重い出来事5.11、そのほか2.00）。話題化を起こさない（`topic.monthly` 0）人生は10.99回と7.11回で、話題化の重い局面を除く数は同じ（表現の出来事と見直しは止まる回数を増やさない）。見直しの欄が付いた転換期の選択は1人生あたり2.85回（入れた人生1.07回）、勧めた（負担に気づいた後の）欄は引いた見せ方の人生で0.03回。公開表現の記録（1人生あたり、おまかせを切った人生。QS1／引いた見せ方）: 好きな話題で早口9.12／9.19、うっかり7.30／7.53、舞台裏5.13／5.08、振り返り2.63／2.63、撮り直し（非公開）2.43／2.50、印象差2.14／2.22、勝負の熱1.83／1.91、呼び名1.67／1.73、気遣い1.13／1.19、仲間の前の自然さ0.15／0.65、素の言い回し0.18／0.53、馴染む0.50／1.60、負担に気づく0.01／0.06、話題化1.00（重い局面0.42）。QS1 の人生にも素の言い回しなどがあるのは、見直しの答え方で別の見せ方に替わる人生があるため。演出は表現の出来事の21％／23％。反応（架空のコメント）は公開の記録1件あたり1.50件（1人生48.8／50.4件）。1人生の時間は、おまかせを切った人生で中央0.43秒・90%点0.93秒・最大3.30秒（引いた見せ方は0.40・0.90・2.67秒）、入れた人生で中央0.37秒・90%点0.87秒・最大2.89秒（引いた見せ方は0.43・0.93・3.68秒）。保存は、切った人生で中央1.29MB・90%点2.30MB・最大5.26MB、入れた人生で中央1.26MB・90%点2.35MB・最大6.14MB。表現の出来事の密度と、自然体・選んだ見せ方ごとの数の偏り、素の言い回しの少なさ（D4 の値のまま）は、利用者が遊んでから判断する（EXPRESSION の未決事項）。
- 一括の測定（`test/integration/batch.js`、`VTL_BATCH=1` のときだけ登録。既定100人生）: 合否に使わず、時間・保存の大きさ・一周の重大選択の数の分布を出す。v0.1.0の実測（100人生、`answerKeyed`）: 1人生の時間は中央0.21秒・90%点0.61秒・最大1.98秒（目標2秒、上限10秒の内）、保存は中央1.34MB・90%点2.47MB・最大5.91MB（書出し0.31秒以内、最大の保存の読込み約0.2秒。画面の読込みの上限20MBの内）、一周の重大選択は平均5.20回（最少0、最多11。動画5.66、Shorts 5.85、楽曲5.21、配信4.29）。重大選択の数は利用者の判断（遊んでから決める）でこのままにし、調整しない。時間のかかる人生の主な部分は活動の計算（視聴者と寄与）で、核の検査とハッシュは15%程度。v0.2.0 の実測（100人生、`answerKeyed`。年代・キャラ設定の作業の後）: 1人生の時間は中央0.30秒・90%点0.68秒・最大2.10秒（上限10秒の内）、保存は中央1.22MB・90%点2.59MB・最大5.42MB、一周の重大選択は平均5.32回（最少1、最多11）。選択ごとの1人生あたりの数は、配信を始めるか1.27、形式の見直し0.98、上京0.36、休止明け0.34、休養0.31、告白0.28、子ども0.22、活動の区切り0.22、オーディション0.21、事務所からの声0.21、資金不足0.20、将来0.19、最初の仕事0.18、解散の後0.15、家族の事情からの復帰0.10、独立0.09、専業0.01。所属の出来事の重大選択は平均0.66回（ERA D7 の目安0.5程度）。名義の交代は100人生で18回（合格5、独立3、解散5、転生5）。年代の測定は `batch.js` の2つ目の試験が出す（開始年ごとの初期の所属・モデルの方式・形式の分布）。世界の値の読取りは、核が見え方の写しと日・名義ごとの値を覚えて使い回す（D2 の `world`）。覚えない作りでは1人生の時間が年代の作業の前の約1.8倍だった。v0.3.0 の実測（100人生、`answerKeyed`。おまかせと公開表現の作業の後）: 1人生の時間は中央0.49秒・90%点0.97秒・最大2.93秒（上限10秒の内）、保存は中央1.29MB・90%点2.30MB・最大5.26MB（書出しは中央0.08秒・最大0.34秒）、一周の重大選択は平均11.41回（最少2、最多18。動画12.84、Shorts 11.64、楽曲11.00、配信10.08）。
- 内容の拡張の通し試験（`test/integration/content.test.js`）: 仲間・活動の機会（設定上の誕生日とファンアートを含む）・重い出来事のそろった人生が、操作の列からのやり直しと、仲間の記録の後の重い出来事の選択・週の途中での保存と読込みの後も同じになること（AT14（一部））、最初の8人生で仲間と機会の出来事と重い出来事が起こり、結果の節「仲間との関係」が仲間を1人1行で書くこと、活動を終えて後日談になる人生で、仲間との記録が2件以上あれば（後日談の4枚が埋まっていなければ）仲間のカードが出て、その根拠が仲間の記録であること。一括の測定の4つ目の試験（内容の拡張）は、選択ごとの重大選択（重い出来事と企画の話を分けて）、足した出来事と発言の数、後日談の仲間のカードの割合、時間と保存の大きさを出す。内容の拡張の後の実測（100人生、`answerKeyed`）: 一周の重大選択は平均10.87回（重い出来事4.71回: 誹謗中傷1.85、体調2.07、つきまとい0.79。企画の話0.61回。そのほか5.55回）。内容の拡張の前（同じ測り方）のそのほかの重大選択は5.36回で、増えた分は休止明け（0.34 → 0.67）。つきまといの後の休止から戻る選択が重い出来事に伴って足される。重い出来事の回数は利用者が遊んでから判断する（CONTENT の未決事項）。1人生あたりの足した記録は、設定上の誕生日13.0、コラボ6.7、切り抜き5.6、新衣装5.5、リレー5.0、活動周年3.8、ファンアート2.3、大会1.7、設定にちなむ企画1.4、耐久配信1.3、自己紹介1.0、お悩み相談0.9、同期0.4、卒業の見送り0.4。発言は1人生18.5件。後日談で終わる人生で仲間のカードが出たのは、`answerKeyed` で19人生のうち10、活動の区切りで終える方針で32人生のうち22（出ない人生は、仲間との記録が2件未満か、後日談の4枚が埋まっている）。1人生の時間は中央0.35秒・90%点0.75秒・最大2.40秒、保存は中央1.26MB・90%点2.28MB・最大5.41MB。

## 影響範囲

- このrepoに新しく作るファイルの持ち主と構成をD1で決める。既存のファイルでは README の「文書」の行に、この文書への参照を足すだけ。仕様の写し `docs/spec/` は変えない。
- 4つの領域の設計（人物と簡単スタート、活動・人気・収支、生活・イベント・活動の終わり、観察の画面）は、この文書の差込口（D2）、器（D3）、段階と番号の帯（D2）、乱数の決まり（D8）、調整値の形（D11）、ATの割り当て（D12）を前提にする。
- 運用のEXE、設定、platformの保存先、他のプロジェクトには触れない。
- モデルへの影響: なし（ゲームのrepoの設計で、GR・WC・agent-invokerの状態と遷移を変えない）。

## 未決事項

| 論点 | 選択肢と推奨 | 決める人 | 決めるために必要なこと |
|---|---|---|---|
| ブラウザの種類が違っても同じ結果になるか | `detmath` で揃える方針（D8）。確かめるのはたねコード（21.8の3つ目）の版 | 後の版の設計 | 複数のブラウザでの比較 |

## 実装と確認

設計の採用後に起票する核の実装work（1つのworkは1つのまとまった変更）:

| 順 | work（題名の案） | 中身 | 先に要るもの | 試験（AT） |
|---|---|---|---|---|
| 1 | 計算の土台を作る | `src/core/` の calendar、detmath、hash、rng、params、registry、version、`src/areas.js`、領域の空の入口（`src/person/index.js`、`src/activity/index.js`、`src/life/index.js`、`params/person.json`、`params/activity.json`、`params/life.json`、`params/ui.json`）、`params/core.json`、`test/helpers/`、ソースの規則の試験、README | 設計の採用 | AT17（一部: ソースの検査）、AT23（暦の部分）、AT33、核の単体試験 |
| 2 | 状態と境界の進行を作る | state（器）、engine（段階と番号、D5の手順）、weeks、ledger、events と choices（定義、予定、選択待ち、回答、月の上限）、終了の処理、核の読取り。試験用の仮の領域で画面なしに最後まで動かす | 1 | AT03、AT04（計算の部分）、AT06（一部）、AT07、AT08（一部）、AT15（実行中の検査）、AT16、AT22、AT23 |
| 3 | 保存と読込み、停止の制御を作る | save（形、版の拒否、checksum、検査）、session（停止の理由、速度、tick、月内進捗、generation）、`src/api.js` | 2 | AT04、AT05、AT06、AT14、AT15（読込みの検査）、AT19、AT24（一部） |
| 4 | 人生を画面なしで最後まで動かす試験 | 実際の3領域をつないだ通し試験（D12）、時間と保存の大きさの測定、全領域を合わせた一周の重大選択の数の測定と報告（重みの調整は各領域）、必要なら核の調整 | 3、人物・活動・生活の実装 | AT20、AT26、AT72（一部）、AT75、AT91、AT03・AT14（実際の領域で） |

領域の実装が核に求めるもの（統括の依存の順のため）:

| 領域の実装 | 先に要る核のwork | 理由 |
|---|---|---|
| 人物と簡単スタート | 2 | 乱数・調整値・差込口（1）に加え、`startRun` で器を作る流れ（2）で開始設定を確かめる |
| 活動・人気・収支 | 2 | 段階と番号、器（名義・チャンネル・公開物・能力）、週の集計、台帳、選択の仕組み |
| 生活・イベント・活動の終わり | 2 | 段階と番号、出来事と選択の仕組み、台帳、終了の処理と `epilogue` |
| 観察の画面 | 3 | `src/api.js`、読取り、停止の制御、保存の文字列 |

- 確認の方法: 各workの作業場所の直下で `node --test` がすべて通る。skipがあれば数と理由を報告に書く。
- 設計の文書の確認（このwork）: 文書を通して読み、goalの受入条件の各行が「実装と確認」のどのworkで満たされるかを確かめた（1行目はこの文書と採用、2行目はwork 3と4、3行目はwork 2と3）。

## 実装への引き継ぎ

- 変更するファイルと関数（このrepo。すべて新規、README だけ変更）:
  - work 1: `src/core/calendar.js`（`toDay`、`fromDay`、`daysInMonth`、`ym`、`addMonths`、`nextMonthStart`、`weekIndex`、`weekStart`、`endDateFor`）、`src/core/detmath.js`（`exp`、`log`、`pow`）、`src/core/hash.js`（`hash32`、`canonicalJson`、`hashJson`）、`src/core/rng.js`（`seedsFromMaster`、`keyedUniform`、`stream`、`bindRng(area, seed)`）、`src/core/params.js`（`validateParamsFile`、`unwrap`、`paramsHash`、`PARAM_FILES`）、`src/core/registry.js`（差込口、段階と番号の検査）、`src/core/version.js`（`SAVE_FORMAT`、`GAME_VERSION`、`CORE_VERSION`）、`src/areas.js`、領域の空の入口、`params/*.json`、`test/helpers/*.js`、`test/core/rules.test.js` ほか、README。
  - work 2: `src/core/state.js`、`src/core/entities.js`（名義・チャンネル・公開物・能力の関数）、`src/core/weeks.js`、`src/core/ledger.js`、`src/core/events.js`、`src/core/engine.js`（`startRun`、`resumeGame`、`advance`、`choose`、`endObservation`、`finishEpilogue`。選択待ちの出し方と回答もここ）、`src/core/views.js`、`test/helpers/stubAreas.js`、`test/helpers/game.js`。
  - work 3: `src/core/save.js`（`serializeState`、`parseSave`、`checkState`、`validateState`、`currentVersions`）、`src/core/setup.js`（`quickStartWith`、`describeSetupWith`）、`src/core/facade.js`（`toFacade`、`createSessionFor`）、`src/core/engine.js`（`loadGame`、`game.save`、核の節）、`src/core/views.js`（読取りの形）、`src/core/session.js`（`createSession`）、`src/api.js`、`test/helpers/game.js`（`replayOps`）。
  - work 4: `test/integration/support.js`（`runLife`、`findSeed`、`POLICIES`、`answerFor`、`statusPeriods`、`majorChoices`）、`test/integration/lives.test.js`、`test/integration/batch.js`。
- 確認のコマンド: WCの作業場所の直下で `node --test`。全件が通り、失敗0件で通ったと判断する。work 4 は通し試験の所要時間と保存の大きさを出力する。
- 受入条件の確認方法:
  - 設計が docs/design にあり採用されている: この文書のcommitと、統括による採用。
  - 同じseedと操作の列から同じ結果、保存・読込み後の続きも同じ: work 3 の `AT14` と保存・読込みの試験（試験用の仮の領域）、work 4 の実際の領域での同じ試験。
  - 週と月の境界、独立した停止の理由、選択待ちの保存と復元: work 2 の `AT23`・`AT06`、work 3 の `AT24（一部）`・`AT04`・選択待ちの保存と復元の試験。
- 実装で触らないもの: `docs/spec/`、他の領域のファイル（D1の表）、mainの置き場所とリリースの専用worktree、運用のEXE・設定・platformの保存先。
