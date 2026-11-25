# 活動・人気・収支

## 目的と受入条件

- 実現すること（対応するgoalの目的）: 活動形式（動画のみ、音楽のみ、Shortsのみ、配信、複合型、形式の転換）、能力と視聴者、登録者・同接・作品の再生と寿命、収入と利益、活動の負荷を動かす。仕様の4章、8章、9章。
- 受入条件（goalの受入条件と同じ内容）:
  - 動画だけの人生と配信の人生が、画面なしで最後まで進む
  - 配信していない期間の同接を0と区別して記録する
  - 人気と能力を直結させず、収入と利益を分けている

## 背景と問題

v0.1.0（仕様21.2の段階A、21.3の段階B、21.8の1つ目）は、核と人物・活動・生活・画面の各領域を別々のセッションが並行して作る。全体構成（[ARCHITECTURE.md](ARCHITECTURE.md)）は、活動の持ち物（D1）、差込口と番号の帯（D2）、器（D3）、週の記録と台帳（D4）、出来事と選択（D6）、乱数（D8）、調整値の形（D11）、ATの割り当て（D12）を決めている。この文書は、その上で活動の計算の中身を決める。

仕様は、作品の再生と登録者、同接とコメント、能力、時間と疲労、売上と受取を別々に扱うこと（8.2、9.2、19.5）を求めるが、式と値の多くは「仕様案」「暫定」で、パラメータ集P-22は値の一覧だけを持つ。式が決まっていないと、試験（AT09、AT25、AT27、AT28、AT30、AT31、AT39、AT145）も画面の読取りも作れないので、ここで決める。

前提にした事実（仕様の写し `docs/spec/` を読んで確認）:

- 形式・題材・距離感・習慣は別の設定（4.1）。liveMode は `off`／`one_off`／`regular` で、`off` なら自動の配信をしない（4.2）。単発を選んでも定期にしない（4.4、付録A.1）。
- デビューは名義で初めて作品か配信を公開した日（2.1）。
- 能力は8軸0〜100で閲覧専用。人気と能力を直結させず、発見・登録・再訪・配信の視聴を別に処理する（8.1、8.2）。
- 作品は初動、継続流入、遅れた拡散、旧作の再発見、別作品からの流入で伸びる。再生は人数ではない（8.3）。
- 同接は登録者×固定率にしない（8.4）。配信なしはnull、配信して視聴者0なら0（6.4、AT07）。
- 配信コメントの期待量は「同接×配信分数×参加率×毎分投稿率」、作品コメントは別（19.5）。総数は集計し、文面は代表だけを出す。表示用の乱数で総数を変えない（18.3）。非公開の私生活をコメントへ漏らさない（10.3、31.5、AT39、AT145）。
- 売上・本人受取・活動利益・本業収入を分ける（9.2）。資金は負にせず、借入・退職をしない（9.3、AT09）。
- 調整値の候補はP-22（M9の週次シミュレーション）。全数値が仮置きのゲーム設定。人物の初期の主活動は動画／Shorts／音楽／配信の4つで、非配信の3形式は liveMode=off（P-18b）。
- 仕様は過去の会話の収益条件をそのまま確定値にしないとする（20.1）。

## 決定

### D1: 形式は6つ、liveMode は3つの値で持ち、形式ごとに時間の配分と作る公開物の種類を決める

| 項目 | 内容 |
|---|---|
| 決めたこと | 名義の形式は `video`（編集動画中心）、`shorts`、`music`（楽曲・MV中心）、`stream`（生配信中心）、`mixed`（複合型）、`audio`（録音のASMR・音声作品中心。D18）。公開物の種類は `video`、`shorts`、`music`、`stream_video`（配信者の企画動画）、`short_video`（Shorts のない日の短い動画）、`asmr`（録音ASMR）、`voice_product`（有料の音声作品）、`voice_trial`（その試聴）、`music_original`（オリジナル曲。他の領域が作り、活動が取り込む）の9つ。形式ごとに、作る種類と、活動の時間を制作・配信（準備を含む）・練習に分ける割合を下の表で決める。`stream` は常に liveMode=`regular`。`stream` 以外は `off` が基本で、`regular` にしたときは配信の割合を `live.regularStreamShare`（0.3）にし、制作と練習を同じ比で縮める。`one_off` は配信開始の選択（D10）の「一度だけ試す」だけで生じ、その1回の後に `off` に戻す。 |
| 理由 | 4.1の「公開の形」と4.2の liveMode を別に持てば、動画勢が配信を始めても形式は変わらず、配信をやめても動画勢に戻るだけになる（4.4、AT28）。P-22の形式ごとの配分をそのまま使える。複合型は人物の初期値に出ない（P-18b）が、仕様21.1が形式の1つとして求め、形式の見直し（D10）の行き先になる。 |
| 検討した他の案 | 配信を始めたら形式を `mixed` に変える案: 単発の後に形式が変わったように見え、AT28の「単発で定期化しない」と紛らわしい。配信のアーカイブを公開物にして再生を数える案: 配信の多い人生で公開物が数千件増え、保存と計算が重くなる。配信の価値は同接と支援で表し、アーカイブは後の版にする（未決事項）。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。仕様4.1、4.2、4.4、21.1、P-22、P-18bに基づく。 |

| 形式 | 作る種類（重み） | 制作／配信／練習（liveMode=off） | 由来 |
|---|---|---|---|
| `video` | video 1 | 0.85／0／0.15 | P-22 formats.video |
| `shorts` | shorts 1 | 0.9／0／0.1 | P-22 formats.shorts |
| `music` | music 1 | 0.75／0／0.25 | P-22 formats.music |
| `stream` | stream_video 1 | 0.2／0.65／0.15（常に regular） | P-22 formats.stream |
| `mixed` | video 0.5、shorts 0.3、music 0.2 | 0.85／0／0.15 | 設計（動画の配分に3種類を混ぜる） |
| `audio` | asmr 0.8、voice_product 0.2（公開した asmr が5件に満たない間は asmr だけ） | 0.85／0／0.15 | DREAM D13（配分は video と同じ） |

| 種類 | 制作時間 | 制作費 | 到達の倍率 | 能力の重み（歌唱・画力・身体・ゲーム・トーク・掛け合い・企画・編集） | 由来 |
|---|---|---|---|---|---|
| `video` | 24時間 | 1,000円 | 1 | 0, 0.1, 0, 0.1, 0.1, 0, 0.3, 0.4 | P-22 formats.video |
| `shorts` | 8時間 | 200円 | 1.2 | 0, 0.1, 0.1, 0.1, 0.2, 0, 0.2, 0.3 | P-22 formats.shorts（到達の倍率は遊んだ後の調整の利用者の決定。下の項目） |
| `music` | 160時間 | 5,000円 | 2 | 0.5, 0, 0, 0, 0, 0, 0.2, 0.3 | P-22 formats.music |
| `stream_video` | 40時間 | 500円 | 0.6 | 0, 0, 0, 0.2, 0.4, 0.2, 0.1, 0.1 | P-22 formats.stream（配信者が作る企画・まとめの動画と解釈） |
| `short_video` | 8時間 | 200円 | 1 | 0, 0.1, 0.1, 0.1, 0.2, 0, 0.2, 0.3 | ERA D3（時間・費用・能力の重みは shorts、発見は通常の動画） |
| `asmr` | 16時間 | 500円 | 0.8 | 0, 0, 0, 0, 0.3, 0.05, 0.2, 0.45 | DREAM D13 |
| `voice_product` | 60時間 | 20,000円 | —（再生なし。販売本数） | 0.05, 0, 0, 0, 0.45, 0.05, 0.2, 0.25 | DREAM D13 |
| `voice_trial` | —（作品に含む） | — | 0.5 | `voice_product` と同じ（品質も作品と同じ値） | DREAM D13 |
| `music_original` | —（取り込みだけ） | — | 2 | 0.5, 0, 0, 0, 0, 0, 0.2, 0.3 | DREAM D13 |

- 公開物の種類はこの表の9つで、核の器はこの値を受け付ける（ARCHITECTURE D3）。
- Shorts は年代の機能の解禁の日（`ctx.world.at(日).unlocked.shorts`。ERA D3）から作る。解禁の前は、形式の shorts の重みを `short_video`（通常の公開先に出す短い動画）に移す。`shorts` 形式の人も解禁の前は短い動画を作り、解禁の日から Shorts を作る。形式（志向）は変えない。
- Shorts の到達の倍率1.2は、遊んだ後の調整の利用者の決定（2026-11-24。Shorts中心の人生の最後の登録者の中央値を、動画中心の人生の約4倍にする）。おまかせで始めた200人生（`answerKeyed`）で、Shorts中心の人生の最後の登録者の中央値は動画中心の約3.5倍（P-22 の倍率2では約11倍）。Shorts中心の人生は200人のうち26人と少なく、測る人数で倍率が3.5〜4.7倍ほど揺れる。
- 配信1回は、`stream` 形式なら本番2時間＋準備1時間、他の形式なら本番3時間＋準備1時間（P-22の streamSessionHours、streamPreparationHours）。配信の能力の重みは `stream_video` と同じ行（P-22 formats.stream）を使う。
- 楽曲は自動ではカバー（歌ってみた）だけを作る。オリジナル曲（`music_original`）は夢の領域の企画が作って公開し、活動が取り込む（D18）。
- 公開物ごとに題材（`theme`）を種類の候補から活動の乱数で一様に1つ選んで持つ（例: video はゲーム実況・雑談・お絵かき・企画・解説）。題材は作品カードとコメントの文面だけに使い、数値に効かせない。

### D2: 活動に使う時間は、生活が渡す空き時間に距離感・ペース・疲労を掛けて決め、疲労は時間でたまり日数で抜ける

| 項目 | 内容 |
|---|---|
| 決めたこと | 期間 `[from, to)`（n日）ごとに、使う時間 H = A × 距離感の割合 × ペース × 疲労の係数。A は生活が書く `ctx.period.timeBudget.availableHours`（欄が `null` なら0）。距離感の割合は `time.distanceShare`（`hobby` 趣味0.4、`balanced` 本業と両立0.7、`career` 将来は専業志向1.0。値の集合は4.1と人物の設計に合わせる）、ペースは通常1.0・控えめ0.6（`time.calmPace`。D10の選択で変わる）、疲労の係数は `1 − maxFatigueReduction × F ÷ fatigueLimit`（F は期間の始めの疲労）。H から、その月のレッスン（D8）の分を先に取り、残りを D1 の割合で制作・配信・練習に分ける。期間の終わりに `F ← min(fatigueLimit, max(0, F + fatiguePerHour × H − recoveryPerDay × n))`。名義が活動中でない（休止・終了）期間と、後継の名義のデビュー前（チャンネルがない。D17）は H = 0。使った時間を `ctx.period.activityHours` に書く。 |
| 理由 | 9.1の「生活から自動的に活動可能量を決め、時間表を埋めさせない」と、4.1の距離感（時間・投資の傾向）を1つの式で表せる。P-22の値では1日5時間を超えて使うと疲労がたまり、疲労が使える時間を減らして釣り合うので、専業化しても疲労と制作負担の限界が残る（9.1）。疲労は技術値を下げない（8.1、P-22 time）。 |
| 検討した他の案 | 空き時間を全部使う案: 兼業の趣味の人まで毎日5時間活動し、距離感の設定が効かない。疲労を日ごとに計算する案: 期間は最長7日で、期間の始めの値で十分に近く、日ごとの繰返しを避けられる。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。仕様4.1、8.1、9.1、9.4、P-22 time、ARCHITECTURE D2・D11に基づく。距離感の割合とペースは設計の仮置き。 |

- 小さな調整は自動で行う（9.1）: 疲労で使える時間が減るのが自動の縮小。疲労の係数が `events.fatigueFactorLow`（0.6）を下回ったら「疲れがたまり、ペースが落ちた」を記録する（D11）。大きな縮小（ペースを落とす）は選択にする（D10）。
- 疲労は活動が持ち、表示用に読み出す（D14）。疲労を病名や卒業の判定に使わない（9.4）。
- 企画の時間（D18、DREAM D10）: H のうち、レッスンの後、制作・配信・練習に分ける前に、夢の領域が求めた時間 `projectDemand.hours` を残りの範囲で企画に回す。H は変わらないので、活動の合計の時間と疲労は企画があっても同じ。
- ペースは2つあり、どちらも掛ける: 活動のペース（`state.areas.activity.policy.pace`。形式の見直しの選択で決め、変えるまで続く）と、生活のペース（生活の期限付きの調整 `modifiers.pace`。休止明けなど生活の側の理由で一時的に掛かり、生活が `availableHours` に掛けた後の値を渡す）。理由と期間が別の決定なので、片方がもう片方を打ち消さない設計にした。今の値では、2つが重なったときのペースの係数の最小は 0.6 × 0.6 = 0.36（生活の `rest.paceFactor` 0.6 と活動の `time.calmPace` 0.6）。距離感（趣味0.4）と疲労の係数（最小0.2）まで重ねた、休止以外で H が空き時間に占める割合の下限は 0.4 × 0.36 × 0.2 ≈ 0.029 だが、使う時間が少ないと疲労はたまらないので、実際の下限はほぼ 0.4 × 0.36 ≈ 0.14。
- 時間と疲労は期間の始めの値で計算するので、期間の分け方が違えば制作の進み方が少し変わる。境界の日はseedと操作の列で決まる（ARCHITECTURE D4、D5）ので、同じseedと操作の列なら同じ結果になり、保存と読込みの後も変わらない。期間の分け方に依存しないのは、公開済みの作品の再生と再発見の日（D4）。

### D3: 制作は1件ずつ時間を積み、費用を確保できたものだけを進め、作り終えた日に公開する

| 項目 | 内容 |
|---|---|
| 決めたこと | 制作中の公開物は常に1件まで。制作の時間を日割りで積み、必要な時間に達した日を公開日にする。同じ期間に余った時間は次の1件に回す（Shortsは1期間に複数件公開できる）。次の種類は形式で決まり、`mixed` は活動の乱数で重みから選ぶ。1件を始めるとき、その制作費を台帳で確保する。確保できなければ始めず、その時間は練習に回し、月初（段階1、番号30）と以後の期間で確保を試し直す。公開の日に確保した額を活動費として払う。デビューの公開物は `slice.init` でデビュー日（`run.startDate`）に公開する。形式が `stream` なら、最初の期間の処理がデビュー日に初配信（特別配信）を行う。 |
| 理由 | 9.5の「曲や長い動画が数か月にまたがっても、毎月必ず公開させない」と、P-22の「月初に制作1件分を確保、制作費は公開時に一度だけ支出」を満たす。確保できないときに始めないので、資金が負にならず、任意の支出で生活上の不足を作らない（9.3）。 |
| 検討した他の案 | 毎月決まった本数を公開する案: 楽曲（160時間）が毎月公開され、9.5に反する。費用を借りてでも制作する案: 9.3、AT09に反する。費用を始めた日に払う案: P-22の「公開時に支出」と違い、中止の扱いが要る。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。仕様2.1、9.3、9.5、13.1、P-22、ARCHITECTURE D3に基づく。 |

- 公開物は、制作を始めた時点で核の器に `in_production` で作り、公開日に `published` にする。作品カードに「制作中」と進み具合を出せる（D14）。
- デビューの公開物の制作費は0円（準備は人物のダイジェストに含まれる。2.1）。品質はデビュー時の能力で決まる。
- 休止中は制作を進めない。確保した額はそのまま残し、復帰後に続ける。
- 形式を変えても（D10）、制作中の1件は元の種類のまま仕上げる。名義が替わったとき（D17）は、制作中の1件を取りやめる。
- 1件の制作の時間と本人が払う制作費は、始める日の世界の値（ERA D4、D6）で決める。名義の見た目が3Dで、種類が `model3d.production.kinds`（video、stream_video）なら、時間を `hoursFactor`（1.2）倍にし、制作費に3Dを使う費用 `useCostYen`（3,000円）を足す。所属先の支援の割合 `support.costShare` の分を除いた額（円未満切捨て）だけを確保して払う。
- 公開の日に、品質・偶然の幅・既存の支持など公開物の固定の値（D4）を決めて `state.areas.activity` に持つ。

### D4: 再生は公開物ごとに、発見（初動・継続・遅れたバズ・旧作の再発見・波及）と登録者の視聴を分けて日ごとの式で求める

| 項目 | 内容 |
|---|---|
| 決めたこと | 公開物 r の発見の基準 `b = dailyReach × 到達の倍率 × 品質 × 偶然の幅 × 支持 × 年代と所属の倍率`。品質 `q = qualityFloor + (1 − qualityFloor) × Σ 重み×能力 ÷ 100`（公開日の能力、0.4〜1.0）。偶然の幅は `variationMin × (variationMax ÷ variationMin)^u`（対数一様、0.1〜2）。支持 `= 1 + supportBoost × ln(1 + 公開日の登録者 ÷ supportScale)`。公開からの日数 a の日の再生を、次の源の和にする: 初動 `b × e^(−a/decayDays)`、継続 `b × tailRatio`、遅れたバズ（下記）、旧作の再発見（下記）、波及（下記）、登録者の視聴 `公開日の登録者 × subscriberViewShare ÷ decayDays × e^(−a/decayDays)`。期間の再生は日ごとの和を等比級数の閉じた式で求め、公開物ごとの実数の累計を持って、整数の再生は累計の切捨ての差にする。 |
| 理由 | 8.3の5つの源を別に持てば、AT27の「初動、遅れたバズ、旧作再発見が再生と登録に別々に現れる」を、寄与（D5）に源の名前を付けて確かめられる。品質の幅（2.5倍）より偶然の幅（20倍）とバズ（最大200倍）が大きいので、能力が高くても届かない作品、能力が低くても伸びる作品ができる（8.2）。日ごとの式なので、期間の分け方（週・月・選択の日）が変わっても同じ値になる（P-22「分割境界の数には依存しない」）。 |
| 検討した他の案 | 能力から再生を直接決める案: 8.2に反する。週ごとに乱数で再生を決める案: 期間の分け方で結果が変わり、D8（ARCHITECTURE）の再現の決まりに合わない。旧作の再発見の倍率を基準 b に掛ける案: 1回の再発見が初動の25倍になり、再生のほとんどが再発見になる。再発見は継続流入の25倍（P-22の rediscoveryMultiplier を継続流入に掛ける）とし、大きく伸びるのはバズに分けた。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。仕様6.5、8.2、8.3、12.6、13.2、P-22 discovery・audience、P-07 EV29・EV30に基づく。バズ、支持、登録者の視聴、旧作の区切りは設計の仮置き。 |

遅れたバズ（EV29「動画・曲のバズ」）:

- 公開の日に、確率 `buzz.chance`（0.02）でバズする作品かを決める（キー `activity|buzz|<公開物id>`）。バズする作品は、公開から `buzz.delayMinDays`〜`buzz.delayMaxDays`（7〜56日）の一様な日に始まり、その日の再生 `b × m` から `buzz.decayDays`（21日）で減る。倍率 m は `buzz.multiplierMin`〜`buzz.multiplierMax`（5〜200）の対数一様。
- 始まった日に出来事を記録し（D11）、その出来事のidを寄与に付ける。

旧作の再発見（EV30）:

- 公開から `rediscoveryAfterDays`（21日）を過ぎた日ごとに確率 `rediscoveryDailyChance`（0.0004）で起きる。日ごとに乱数を引かず、次に起きる日を幾何分布で引いて持つ: `次の日 = 起点 + floor(ln(u) ÷ ln(1 − p))`（キー `activity|rediscover|<公開物id>|<回数>`）。起点は最初は公開日＋21日、2回目からは前の再発見の終わり。
- 起きた日の再生 `b × tailRatio × rediscoveryMultiplier` から `decayDays` で減り、`discovery.waveMaxDays`（196日）で終える。同じ作品で重ならない。
- 公開から `discovery.oldWorkDays`（180日）未満で起きたものは「遅れて伸びた」、以上は「旧作の再発見」と記録する。どちらも源は `rediscovery`。

波及（6.5、8.3「別作品からの流入」）:

- バズの再生の `buzz.spillRatio`（0.1）を、同じチャンネルの別の作品のうち累計再生が最も多いもの（同じなら id の小さいもの）に足す。源は `spill`、寄与にはバズの出来事のidと `effect: 'spill'` を付ける。バズ本体の再生から引かない（別の視聴として足す）。

年代と所属の倍率（ERA D2、D4、D6）:

- 公開の日の `ctx.world.at(公開日, 名義id)` から、種類ごとの普及 `spread.reach[種類]` × 3Dの表現（見た目が3Dで、種類が `model3d.production.kinds` のとき `spread.model3dVideo`）× 所属の宣伝（所属していれば、宣伝する種類 `support.promotionKinds` は `support.promotion`、ほかの種類は `support.offKindPromotion`）。公開の日に1度だけ決めて基準 b に入れるので、後の年代の変化は公開済みの作品の b を変えない。
- 再発見の日ごとの確率に、次の日を引く日の `spread.rediscovery` を掛ける（1を超えない）。波及の量に、期間の始めの日の `spread.spill` を掛ける。

- 公開からの日数が `10 × decayDays` を超えた作品は初動と登録者の視聴を0として計算を省く（e^−10 未満）。
- 名義が終了した後と観察の終了後は計算しない（週を作らない。ARCHITECTURE D4）。休止中も公開済みの作品の再生は続く（6.4、15.1）。再生・登録・波及を計算するのは今のチャンネルの作品だけ（D17）。

### D5: 登録は発見の再生から到達人数を見積もり、チャンネル内の重なりを引いて決め、解除は登録者数から日ごとの率で別に決める

| 項目 | 内容 |
|---|---|
| 決めたこと | 期間ごとに、発見の源（初動・継続・バズ・再発見・波及）の再生 × `uniqueReachRatio` を作品と源ごとの到達人数とし、合計 T から重なり `overlapRatio × (T − 最大の作品の到達)` を引いた U をチャンネルの到達人数にする。新規登録の期待値 `g = U × subscribeRate ＋ 配信の通りすがり × stream.walkInSubscribeRate`（D6）。解除の期待値 `u = 今の登録者 × dailyChurnRate × n`（休止中も同じ率。休止を減点にしない。20.4）。どちらも端数を活動の状態に繰り越して整数にし（`G = floor(繰越 + g)`、残りを次へ）、解除は今の登録者を超えない。G と U を `ctx.metrics.add` で週に足す。登録者の視聴の再生からは登録を作らない（既に登録している人の視聴のため）。 |
| 理由 | 8.3の「再生1回ごとに登録者を増やさない」「チャンネル単位で獲得を調整し、寄与内訳と総数を一致させる」と、P-22 audience の手順をそのまま写せる。期待値と繰越しにすると、登録の乱数が要らず、偶然は再生の側（偶然の幅、バズ、再発見）に集まる。解除を別に計算するので、6.1の G（純増でない）と U を別に記録できる。 |
| 検討した他の案 | 到達人数ごとに乱数で登録を決める案: 結果は変わらないのに乱数の呼出しが増える。純増だけを計算する案: 6.1、AT22に反する。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。仕様6.1、6.5、8.3、P-22 audience、20.4に基づく。通りすがりの登録率は設計の仮置き。 |

寄与（MetricAttribution。6.5、AT25）:

- 期間の G を、作品と源の組（と配信の通りすがり）に到達人数の比で配り、最大剰余法で整数にする（同点は源の順 `initial, tail, buzz, rediscovery, spill, stream`、次に公開物id）。再生も作品ごとの整数を源に同じ方法で配る。どちらも配った和が総数とちょうど一致する。
- 週の寄与は、組ごとの和を週末（段階5、番号10）に `{ subscribers: [...], views: [...], otherSubscribers, otherViews }` の形で週の記録の `attribution` に渡す。各項目は `{ source, releaseId, eventId, effect: 'direct'|'spill', amount }`。量の多い順に `limits.attributionEntries`（8件）まで載せ、残りは `other…` にまとめる。載せた和と `other…` の和は、それぞれ G と週の再生にちょうど一致する。
- eventId は、初動・継続・登録者の視聴なら公開の出来事、バズ・再発見なら始まりの出来事、波及ならバズの出来事。どの登録も1つの組にだけ数える（二重に加算しない）。
- 公開物ごとの累計の登録の寄与は、配った G の和を核の器に足す。

活動は、自分が足した G と U から今の登録者数を持ち、`slice.validate`（段階9）で「核の器の登録者数＋進行中の週の G − U」と一致することを検査する（核に週の途中の登録者を問い合わせなくてよい）。

### D6: 同接は常連・最近の視聴者の呼び込み・通りすがりから配信ごとに決め、登録者に固定の率を掛けない

| 項目 | 内容 |
|---|---|
| 決めたこと | 配信の時間 Hs（D2）を1回の時間（本番＋準備。D1）で割った回数を、端数を繰り越して決め、期間の中に均等に置く（i回目は `from + floor((i + 0.5) × n ÷ k)` の日）。1回の平均同接 `C = 常連 R × 参加率 + 呼び込み P + 通りすがり W`。参加率は `attendanceMin`〜`attendanceMax`（0.1〜0.7）の一様、W は 0〜`walkInMax`（8）の整数の一様（乱数のキーは用途 `stream`、日、その日の何回目か）。P は最近の視聴の呼び込みで `stream.viewerPull × 直近の登録者の視聴`（直近の登録者の視聴は、登録者の視聴の再生を `stream.recentDays`（28日）で減衰させて足した量）。視聴者分は `round(C × 本番の分数)`。配信の後に `R += (P + W) × regularConversion`、R は日ごとに `regularRetention` を掛けて減る。通りすがりは D5 の登録の元になる。liveMode=`off` なら配信しない。 |
| 理由 | 8.4の「同接は配信時間、再訪・常連、未登録視聴者等から計算し、登録者×固定率にしない」をそのまま式にした。呼び込みは登録者の数ではなく、最近実際に作品を見た登録者の量に比例するので、長く投稿していないチャンネルは登録者が多くても配信に人が来にくい。常連・通りすがり・参加率はP-22 audience の値。 |
| 検討した他の案 | 登録者数×率で同接を決める案: 8.4が禁じる。常連だけで決める案: 動画で育った人が配信を始めても最初の配信に誰も来ず、付録B.2「配信を一度試す: その回に同接…が現れ」が成り立ちにくい。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。仕様6.4、8.2、8.4、付録B.2、P-22 audience に基づく。呼び込みの率と直近の日数は設計の仮置き。 |

- 通りすがり W の上限は、配信の日の年代の `spread.walkIn` を掛けて決める（`floor(u × (walkInMax + 1) × spread.walkIn)`。ERA D2）。
- 通常の配信は `ctx.metrics.add` で `regularStreamMinutes` と `regularViewerMinutes` を足す。核が週末に `C = 視聴者分 ÷ 配信分`、配信分0なら `null` にする（ARCHITECTURE D4）。配信して C が0なら視聴者分0の配信として記録し、週の C は0になる（AT07）。配信しない人は何も足さないので全週 `null`。
- 特別配信（デビューの初配信、登録者の節目を越えた後の最初の配信＝記念配信）は通常の平均に混ぜず、最高同接 `round(C × stream.special.peakRatio)` だけを週の「特別配信の最高同接」に入れる（6.4）。特別配信では呼び込みと通りすがりを `stream.special.*Multiplier` 倍、参加率を `attendanceMax` にする。
- 単発の配信（D10の「一度だけ試す」）は、通常の配信として固定した日に1回だけ行い、その週の C に出る（付録B.2）。時間は距離感の割合を超えてもよいが、生活が渡す空き時間 A を超えない。A が1回の時間に足りなければ本番の分数を A に収まるだけ縮め、A から準備の時間を引くと0以下なら配信せずに「時間が取れず見送った」と記録する。どちらの場合も、その後 liveMode を `off` に戻す。
- 配信ごとに、日、種類（通常・単発・初配信・記念）、分数、平均同接、最高同接、配信コメント数を、直近 `stream.recentLimit`（30回）まで活動の状態に持つ（StreamSession。17.1）。古い配信は週の記録の集計だけが残る。

### D7: コメントは総数を計算で集計し、文面は表示のときに活動の公開の事実だけから表示用の乱数で選ぶ

| 項目 | 内容 |
|---|---|
| 決めたこと | 作品コメントの総数は、公開物ごとに再生（全部の源）× `commentRate` を端数繰越しで整数にし、週の `workCommentCount` と公開物の累計に足す。配信コメントの総数は、配信1回ごとに期待量 `C × 本番の分数 × chat.participation × chat.postsPerMinute` を、活動の乱数で切り上げか切捨てに丸めた整数（`floor(期待量 + u)`）にし、週の `liveChatCount` に足す。配信がなければ0で、何も作らない。代表コメントの文面は、表示用の読取り `activity.comments`（D14）が、表示用の乱数（ARCHITECTURE D8）で活動の文面の候補から選ぶ。候補は種類・題材・同接の段階・作品の状況（新作・バズ中・再発見中・旧作）で分け、架空の短文だけにする。 |
| 理由 | 18.3、19.5の「総数は集計、文面は代表、表示用の乱数で総数を変えない」を、計算と表示の分離（ARCHITECTURE D8、D9）で守れる。期待量が同接に比例するので、同じ条件なら同接が多いほど多い（AT30）。作品コメントと配信コメントを別の欄に数えるので、同接がnullの週も作品コメントは増え、混同しない（AT31）。 |
| 検討した他の案 | コメントを1件ずつ生成して保存する案: 18.3が不要とし、保存が大きくなる。代表コメントを計算の乱数で決めて保存する案: 表示用の乱数を分ける決まり（ARCHITECTURE D8）に反し、文面の追加で計算の結果が変わる。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。仕様18.3、19.5、19.7、31.1、31.4、AT30、AT31に基づく。参加率と毎分投稿率は設計の仮置き（19.5は「実測値ではなく調整用」とする）。 |

情報の境界（AT39、AT145）:

- 代表コメントの文面と選び方の入力は、活動の公開の事実（公開物の種類・題材・番号・状況、配信の種類・同接の段階、登録者の節目）と、公開物の名義の声（Vとして公開したキャラ設定の語。CHARACTER D2、D4）だけにする。生活の領域の状態、出来事の記録（交際、結婚、子供、別れ、住所、上京、仕事）を読まない。
- 声の候補（CHARACTER D4）: 名義の声があれば、ファンネーム（「{ファンネーム}です！」など）、推しマーク、種族ごとの短い反応（人間と自由入力の種族にはない）、視聴者からの呼び方（「{呼び方}、こんばんは」、新作は「{呼び方}の新作だ」、旧作と再発見中の作品は「{呼び方}の作品、今見てもいい」）を候補にし、表示する数のうち `comments.voiceMax`（1）件まで、表示用の乱数で `comments.voiceShare`（0.5）の割合で混ぜる。総数と表示する数は変えない。名義は、作品はチャンネルの名義、配信はその日までにデビューした最後の名義。候補は `src/activity/comments.js` の `voiceCandidates`。
- 呼び名の候補（EXPRESSION D9）: 名義に、その日（配信はその配信の日、作品は読み取る日）より前に定着した呼び名（公開表現の記録 `expression.nickname` の `args.word`。領域 `expression`、`args.personaId` がその名義のもの）があれば、呼び名を使う常連の候補（「{呼び名}きた」「今日も{呼び名}だった」「さすが{呼び名}」など。旧作には「新作」の文を使わない）を、表示する数のうち `comments.impressionMax`（1）件まで、表示用の乱数で `comments.impressionShare`（0.3）の割合で混ぜる。話題・再発見中の作品には混ぜない（初めて見る人が多い）。ほかの名義の呼び名と、その日より後の呼び名は使わない。総数と表示する数は変えない。候補は `src/activity/comments.js` の `impressionCandidates`。
- 文面の候補に、交際・結婚・子供・別れ・住所・上京・勤務先・本名を指す語と、前世・中の人・性別と年齢を推測する語を入れない。試験で候補の全文を禁止語の一覧と照合する。
- v0.1.0 では、公開された生活の出来事（公開範囲 `public`）にもコメントで触れない。公開した私生活への反応は、公開表現と印象（21.7）の版で足す。
- 未公開の制作途中（制作中の公開物）にはコメントを作らない（31.1、31.3）。

### D8: 能力は活動の時間とレッスンで伸び、上限に近いほど伸びにくく、品質にだけ効く

| 項目 | 内容 |
|---|---|
| 決めたこと | 期間ごとに、制作の時間は作った種類の重み、配信の時間は配信の重み、練習の時間はその期間の制作と配信の重みの時間加重平均（どちらもなければ形式の主な種類の重み）で8軸に配り、軸 j の伸び `practiceGainPerHour × 時間_j × (100 − 能力_j) ÷ 100 × 適性の係数_j` を `ctx` の関数で器の能力に足す。適性の係数は `ability.aptitudeBase + 人物の適性_j`（0.5〜1.5。人物の適性がなければ1）。軸 j は核の軸のid（ARCHITECTURE D3）で、能力・適性・能力の重みはどれもそのidをキーにしたオブジェクトで持つ。ボイトレ（方針 `voiceTraining`）は月初（段階1、番号31）に、費用 `lesson.monthlyCostYen` を台帳の確保分を除いた資金で払えて、前の月に活動に使った時間（H の合計。最初の月は条件なし）が `lesson.monthlyHours` 以上なら行う。その月の期間ごとに時間を日割りで取り、歌唱を `lessonGainPerHour × 時間 × 残距離 × 適性の係数` 伸ばす。払えない・時間がない月は見送り、方針は残す。初月と最終月は費用と時間を観察した日数で按分する（円未満切捨て）。能力は公開物の品質（D4）にだけ使う。 |
| 理由 | 4.3（習慣は費用と時間が許す間継続し、余裕がなければ見送り）、8.1（経験で伸び、疲労で縮めない）、P-22 ability・lesson をそのまま写せる。品質の幅は0.4〜1.0に収まり、偶然とバズより小さいので、能力が人気を決めない（8.2、受入条件3行目）。適性は人物が作る値（PERSONの受け渡し）で、同じ活動でも伸び方に個人差が出る。 |
| 検討した他の案 | 練習の時間だけで伸ばす案: P-22の「経験とボイトレの時間当たり増分」と違い、配信や制作を続けても上達しない。能力を登録や同接に直接掛ける案: 8.2に反する。適性を使わない案: 全員が同じ速さで伸び、人物の違いが初期値だけになる。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。仕様4.3、8.1、8.2、8.5、P-22 ability・lesson、P-18aに基づく。適性の係数は設計の仮置き。 |

- 能力の軸が20の刻み（8.1の目盛り）を越えたら、成長の出来事を記録する（D11）。
- 習慣は v0.1.0 ではボイトレだけ（P-18b の継続方針がボイトレの有無だけのため）。ダンス・制作・演技の習慣は後の版で `lesson` の表に足す。

### D9: 売上（収入源別）・本人受取・活動費を台帳の別の種類に記入し、活動利益は受取から活動費を引いた値として読み出す

| 項目 | 内容 |
|---|---|
| 決めたこと | 期間ごとに、広告の売上（作品の再生 × 種類ごとの `money.adYenPerView`）と支援の売上（通常・特別の配信の視聴者時間 × `money.supportYenPerViewerHour`）を実数で月の集計に足す。月末（段階6、番号10）に収入源ごとに切り捨てて「活動売上（現金でない記録）」を記入し、収入源ごとに `floor(売上 × 受取の割合)` を「本人受取（現金）」として記入する。受取の割合は、月末の日の所属の契約の値（`ctx.world.at().persona.support.receiptShare`。ERA D6）があればそれ、なければ `money.receiptShare`（0.8）。活動費は、公開の日の制作費（確保分から）、月初のボイトレ、月初の3Dを持つ費用、配信開始の準備費（D10）を「活動費」として記入する。会員・案件・作品販売は v0.1.0 では0（P-22「未接続」）で、記入しない。活動利益（受取 − 活動費）は台帳に記入せず、表示用の読取り（D14）が計算して返す。 |
| 理由 | 9.2の「売上・本人受取・活動利益・本業収入を混同しない」と、ARCHITECTURE D4の台帳の種類（活動売上は現金でない記録、本人受取、活動費）に合う。利益を記入しないので、同じお金を二度数えない。P-22の「月末に収入源別売上と分配後受取をそれぞれ切り捨てて精算」をそのまま写せる。 |
| 検討した他の案 | 受取だけを記入する案: 9.2の売上と受取の区別が台帳から消える。利益を月ごとに記入する案: 受取と費用から決まる値を重ねて持つことになる。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。仕様8.4、9.2、9.3、9.5、P-22 money、ARCHITECTURE D4に基づく。Shortsの広告単価は設計の仮置き。 |

- `money.adYenPerView` は種類ごとの表で、video・music・stream_video は0.15（P-22）、shorts は0.015、short_video は0.05（再生1回の広告が動画より小さいという向きだけを入れた仮置き。現実の単価ではない）。
- 有料の音声作品の販売（収入源 `voice`。D18）は、月の販売の売上を活動売上に、`floor(売上 × sales.receiptShare)`（0.6）を本人受取に記入する（所属先の契約の受取の割合は使わない）。
- 取引idは核が決める全領域で共通の形式に従い、人生全体で一意にする。活動の取引は次の要素で区別する: 売上（暦月、収入源）、受取（暦月、収入源）、制作費（公開物id）、ボイトレ（暦月）、3Dを持つ費用（暦月）、準備費（選択のid）。
- 任意の支出（制作費、ボイトレ、3Dを持つ費用、準備費）は、払える分がないときは行わない。生活上の不足を作らない。借入の記入、仕事・居住の変更を活動は一切しない（AT09）。
- 3Dを持つ費用（ERA D4、仕様9.5）: 見た目が3Dの名義が活動中の月は、月初（段階1、番号32）に `model3d.maintenanceYen`（5,000円。初月と最終月は観察した日数で按分）から、所属先の支援の割合を除いた額を任意の支出として払う。払えない月は維持を見送り、出来事を記録する（続けて見送る間は最初の月だけ）。見送っても3Dは外れない。

### D10: 重大選択は「配信を始めるか」（付録A.1、EV32）と「公開形式を見直すか」（EV33）の2つを持つ

| 項目 | 内容 |
|---|---|
| 決めたこと | 下の2つの選択を、月ごとの抽選（`trigger: 'monthly'`）の出来事の定義と、選択の定義として登録する。選択肢と費用・日付は `build` で固定し、回答時に再抽選しない。断っても罰を与えない。同じ提案の再通知は `renotifyMonths`（24か月）の間隔を置く（出来事の定義の再発間隔）。 |
| 理由 | 4.4の「動画勢が配信を始めるか」「定期配信をやめ動画へ戻す、音楽へ比重を移す等も生活を大きく変える場合のみ選択」、9.1の「重大な活動縮小は選択」、付録A.1の契約をそのまま写せる。核の仕組み（ARCHITECTURE D6）を使うので、月の上限・延期・保存は核が扱う。 |
| 検討した他の案 | 配信開始を人気の閾値で必ず出す案: 全員が同じ時期に同じ選択を受け、4.4の「依頼がなくても」とも合わない。形式の見直しを入れない案: 21.1の「形式転換の選択」と、9.1の縮小の選択がなくなる。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。仕様4.4、9.1、12.3、付録A.1、P-07 EV32・EV33、AT28に基づく。確率と間隔は設計の仮置き。 |

配信を始めるか（定義id `activity.video_to_live`、版1。付録A.1）:

| 項目 | 内容 |
|---|---|
| 候補になる条件 | 名義が活動中、liveMode=`off`、形式が `stream` でない、公開済みの作品が1件以上、デビューから `minMonthsSinceDebut`（3か月）以上 |
| 月ごとの確率 | `choices.videoToLive.monthlyChance`（0.02）× その月の年代の `spread.liveStart`（1を超えない。ERA D2） |
| `build` で固定するもの | 今の登録者数、単発の日（選択の日＋`trialDelayMinDays`〜`trialDelayMaxDays`、7〜20日の一様）、定期の準備費 `prepCostYen`（5,000円）と、今の資金で払えるか |
| 選択肢 | `trial`「一度だけ配信してみる」: liveMode=`one_off`、固定した日に通常の配信を1回行い（D6）、その後 `off` に戻す。`regular`「定期配信も始める」: liveMode=`regular`。準備費を払えるなら払い、払えないなら「手持ちの機材で始める」として払わない。`keep`「投稿を続ける」: 何も変えない |
| 取り消し | 単発の日が観察の終わり以降か、その日に名義が活動中でなければ、配信せずに `off` に戻して記録する |

公開形式を見直すか（定義id `activity.format_review`、版1。EV33）:

| 項目 | 内容 |
|---|---|
| 候補になる条件 | 名義が活動中、デビューから `minMonthsSinceDebut`（12か月）以上、前の形式・ペースの変更から `minMonthsSinceChange`（24か月）以上 |
| 月ごとの確率 | `choices.formatReview.monthlyChance`（0.01）。月初の疲労が `fatigueHigh`（60）以上なら `fatigueBoost`（20）倍（0.2） |
| 選択肢（`build` で最大4つ） | 「今の形で続ける」（常にある）。形式の行き先を下の表から活動の乱数で最大2つ（Shorts は解禁の日から。ERA D3）。疲労が `fatigueHigh` 以上なら「ペースを落とす」（ペース控えめ）、ペースが控えめで疲労が `calmRecoverFatigue`（30）未満なら「ペースを戻す」 |
| 効果 | 形式と liveMode を表のとおりに変え、理由を名義の履歴に残す。制作中の1件はそのまま仕上げる（D3） |

| 今の形式（liveMode） | 行き先の候補 |
|---|---|
| `video`（off） | `mixed`、`music`、`shorts`、`audio` |
| `shorts`（off） | `video`、`mixed` |
| `music`（off） | `mixed`、`video`、`audio` |
| `mixed`（off） | `video`、`music`、`shorts`、`audio` |
| `audio`（off） | `video`、`mixed` |
| `video`・`shorts`・`music`・`mixed`・`audio`（regular） | 「配信をやめて投稿に戻る」（liveMode=off、形式はそのまま）、「配信を中心にする」（`stream`）、上の行の行き先（liveMode=regular のまま。`audio` に移った人はASMRの配信になる） |
| `stream`（regular） | 「動画も作る」（`mixed`、regular のまま）、「配信をやめて動画に戻る」（`video`、off） |

- 2つの選択は、一周の重大選択の数（P-17a「一周3～5回程度」。生活の選択と合わせた全体の数）に入る。全体の数は核の統合の作業が測って報告し、活動は自分の月ごとの確率と再通知の間隔で調整する。全体の数は、遊んだ後の調整の利用者の決定で今のまま（全部を入れた後で平均約11.6回。CONTENT の背景）にする。
- 方針の画面から配信開始を検討する経路（4.4）と、日常の方針の変更（queuePolicyChange）は、画面の操作が要るので後の版にする（ARCHITECTURE D9）。
- 2つの選択はおまかせの対象で（OMAKASE D1）、選択の定義に `omakase.pick` を持つ。`pick` は選択肢ごとに調整値 `omakase.videoToLive`・`omakase.formatReview`（OMAKASE D4 の表。選択肢の id から規則への表）の規則を核の `ctx.omakase.score` に渡し、下の条件と活動の理由の行を足す。使うのは選択待ちに示した事実（`build` で固定した引数と選択肢）と、核が渡す基本気質と活動との距離感だけで、乱数・予定・記録は使わない（OMAKASE D3）。`build`・`apply` と発生の条件・確率は変えない。

| 選択 | おまかせの条件と活動の理由の行 |
|---|---|
| 配信を始めるか | 準備の費用が今の資金で払えない（`args.affordable` が false）なら `regular` の重みを0にし、`keep` の理由の先頭に「準備の費用が今の資金を超える」（`activity.omakase.prepCost`）を置く |
| 公開形式を見直すか | 形式の行き先 `to_<形式>` はどれも規則 `to` を使い、`to_stream`（配信を中心にする）は規則 `to_stream` を使う。`pace_calm` の理由の先頭に「疲れがたまっている」（`activity.omakase.tired`）、`pace_normal` の理由の先頭に「疲れが抜けている」（`activity.omakase.rested`）を置く |

### D11: 活動の出来事は、デビュー・公開・バズ・再発見・節目・成長・負荷を事実として記録し、注記と履歴に使う

| 項目 | 内容 |
|---|---|
| 決めたこと | 下の表の出来事を、処理の中で事実が決まったときに `ctx.events.record` で記録する（定義の抽選を通さない派生の出来事）。文章は `text({ prefix: 'activity.', render, line })` の関数が引数から作る（保存には引数だけ）。すべて `track: 'v'`。デビュー、登録者の節目、作品の再生の節目（チャンネルで最初にその再生数に届いた作品だけ）、試しの配信（配信したとき。名義の最初の1回だけ「はじめて」）、記念の配信、話題になった作品（チャンネルで最初に話題になった作品だけ）の記録には `line: true` を付け、核が振る発言の番号の記録に、`line`（`src/activity/lines.js`）が名義の声で代表の発言を作る（CHARACTER D3。語尾の型8つの全部に答え、口癖は最後の文だけ）。 |
| 理由 | 6.5の「作品公開、バズ、旧作再発見を発生日の位置に注記」と、寄与（D5）の eventId を同じ記録でまかなえる。成長と負荷の出来事で、4.3の「苦手だった曲を歌えた等の節目」と9.1の「理由を履歴に残す」を表せる。 |
| 検討した他の案 | 公開をすべて出来事にしない案: 寄与に付ける eventId がなくなる。成長を毎月記録する案: 出来事の密度（P-17a、通常月0〜2件）を超える。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。仕様4.3、6.5、9.1、12.1、P-07、P-17aに基づく。 |

| textKey | 分類 | 公開範囲 | いつ | 対応 |
|---|---|---|---|---|
| `activity.debut` | milestone | public | デビューの公開物・初配信 | EV02 |
| `activity.release` | daily | public | 公開物の公開ごと | EV04、EV07 |
| `activity.buzz` | milestone | public | バズの始まり | EV29 |
| `activity.rediscovery` | milestone | public | 再発見の始まり（遅れて伸びた／旧作の再発見を引数で分ける） | EV30 |
| `activity.milestone.subscribers` | milestone | public | 登録者が `milestones.subscribers`（100、1,000、1万、10万、50万、100万）を初めて越えた | EV31 |
| `activity.milestone.views` | milestone | public | 公開物の累計再生が `milestones.releaseViews`（1万、10万、100万、500万、1000万）を越えた | EV31 |
| `activity.stream.trial`、`activity.stream.special` | milestone | public | 単発の配信（時間が取れず見送った場合を含む）、記念配信 | EV03 |
| `activity.skill` | daily | private | 能力の軸が20の刻みを越えた | EV12 |
| `activity.fatigue` | daily | private | 疲労の係数が0.6を下回った（`events.fatigueQuietMonths` の6か月は再び記録しない） | 9.1 |
| `activity.lesson.skipped` | daily | private | ボイトレを見送った（続けて見送る間は最初の月だけ） | 4.3 |
| `activity.production.waiting` | daily | private | 制作費を確保できず制作を待った（続く間は最初だけ） | 9.3 |
| `activity.model3d.skipped` | daily | private | 3Dを持つ費用を払えず維持を見送った（続けて見送る間は最初の月だけ） | 9.5 |
| `activity.asmr.retake` | daily（中の人 `life`） | private | 最初の3件の asmr の制作を始めた日に、録り直しが決まった（D18） | 29.2 |
| `activity.sales.first` | milestone | public | そのチャンネルで有料の音声作品が初めて売れた（D18。代表の発言を付ける） | 29.3 |

- 選択（D10）の記録と文章は核の選択の仕組みが残し、文章は同じ `text` が `activity.video_to_live.*`、`activity.format_review.*` で作る。
- 活動の出来事は登録者を加算しない。登録の変化は D5 の計算だけで起き、出来事は寄与の印になるだけ（31.4「表示行為だけから登録者を加算しない」）。
- 仲間と活動の機会の出来事（`activity.peer.*`、`activity.costume`、`activity.anniversary`、`activity.selfIntro`、`activity.motifProject`、`activity.fanArt`、`activity.endurance`、`activity.advice`）は、この表の派生の記録ではなく定義（`eventDef`）で起こす（D19、D20 の表）。同期で2人目の仲間ができるときだけ、1人目の記録を定義の中で `ctx.events.record` で作る（記録が仲間の順に並ぶ）。発言を付けるのは D19、D20 の表で「発言」と書いた記録だけ。

### D12: 活動の状態 `state.areas.activity` は、方針・制作・疲労・視聴者・公開物ごとの値・直近の配信・月と週の集計に分け、数と大きさに上限を置く

| 項目 | 内容 |
|---|---|
| 決めたこと | 下の形にする。`slice.init` が作り、`slice.validate` が検査する。数は有限で、人数・時間・金額・再生は負にしない。公開物ごとの値は核の器の公開物と同じ id を持ち、器にない id を持たない。直近の配信は30回、寄与は週ごとに8件と「その他」まで。 |
| 理由 | 7.3の復元に要る値（繰越し、次の再発見の日、常連、疲労、月の集計）が全部ここにあれば、保存と読込みの後も同じ続きになる。上限は保存の大きさ（ARCHITECTURE D10、18.4）を抑える。 |
| 検討した他の案 | 公開物ごとの週の再生を全部持つ案: 1,000件×783週の配列になり保存が大きすぎる。作品カードは今週・先週・累計・話題化の時期で足りる（6.6）。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。仕様7.3、17.1、17.4、18.4、ARCHITECTURE D3・D10に基づく。 |

| 欄 | 中身 |
|---|---|
| `personaId`、`channelId` | 今の名義と、そのチャンネル。後継の名義のデビュー前は `channelId` が `null`（D17） |
| `policy` | `distance`、`voiceTraining`（開始設定から写す）、`pace`（`normal`／`calm`）、`lastChangeDay`（形式・ペースを最後に変えた日） |
| `production` | `seq`（作った件数）、`current`（`releaseId`、種類、必要時間、済んだ時間、確保の有無）、`waiting`（費用待ちの印） |
| `fatigue` | 0〜`fatigueLimit` の実数 |
| `audience` | `subscribers`（活動が数えた今の登録者）、`accG`・`accU`（繰越し）、`regulars`、`recentSubViews`、`streamHoursAcc`、`subMilestones`（越えた節目） |
| `works` | 公開物ごと（取り込んだ公開物は `src` に作った領域、`title` に題。有料の音声作品は `sale` に販売の基準・実数の累計・整数の本数。D18）: id、チャンネルid `ch`、種類、題材、公開日、品質、偶然の幅、基準 b、登録者の視聴の基準、累計の実数（再生・コメント）、今週と先週の再生、バズ（始まりの日、倍率、出来事id、未発生なら予定の日）、再発見（次の日、回数、進行中の始まり・出来事id）、公開の出来事id、越えた再生の節目 |
| `streams` | `recent`（直近30回の StreamSession。コラボ配信は `with` に仲間のid）、`count`、`totalMinutes`、`oneOff`（単発の日と選択のid）、`debutPending`、`specialNext`、`occasionSpecial`（衣装のお披露目・耐久配信で特別配信にする回数。D20） |
| `peers`、`peerSeq` | 仲間（D19）: `{ id, personaId, nameId, label, kind, origin, sinceDay, closeness, state, stateSinceDay, lastDay }` の列と、id の番号 |
| `occasions` | 名義ごとの機会の状態（D19、D20）: `dohkiChecked`、`collabNext`（次の作品か配信をコラボにする `{ peerId, mode }` か `null`）、`lastCostumeDay`、`costumeDone`、`anniversaries`（済んだ月数）、`lastBirthdayDay`（記録した設定上の誕生日の日）、`birthdayDone`、`selfIntroDone`、`fanArtDone`、`enduranceDone`。名義が替わったら作り直す |
| `month` | `ym`、収入源ごと（`ad`、`support`、`voice`）の売上の実数、レッスンの有無、前の月に使えた時間 |
| `week` | 進行中の週の寄与の集計（組ごとの和） |
| `totals` | 人生の合計（制作・配信・練習・レッスン・企画の時間、軸ごとの経験時間） |
| `adoptFrom` | 取り込みの位置（核の器の公開物の並びで、それより前はすべて片付いた位置。D18） |
| `notes` | 出来事を続けて出さないための印（疲労、ボイトレと3Dの維持の見送り、費用待ちの最後の記録の日） |
| `history` | 形式・liveMode・ペース・名義の変更（日、種類、前と後、理由） |

### D13: 活動の処理は、段階と番号の帯の中で下の順に登録する

| 項目 | 内容 |
|---|---|
| 決めたこと | 下の表のとおり。期間の進行（段階3）は1つの処理（番号20）にまとめ、その中で固定の順に小さな手順を呼ぶ。 |
| 理由 | 期間の中の手順（時間→制作→配信→再生と登録→コメント→売上→能力と疲労）は前の結果を次が使うので、1つの処理の中で順に呼べば、手順の間の受け渡しを保存しない一時の値で済む。番号の帯（ARCHITECTURE D2）の中に収まる。 |
| 検討した他の案 | 手順ごとに別の番号で登録する案: 手順の間の一時の値を状態か受け渡し欄に置くことになる。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。ARCHITECTURE D2、D5に基づく。 |

| 段階 | 番号 | id | 中身 |
|---|---|---|---|
| `slice.init` | — | — | 活動の状態を作る。デビューの公開物をデビュー日に公開する（`stream` 形式は初配信を予定にする） |
| 1 月初の計画 | 30 | `activity.budget` | 名義の交代を反映し（D17）、制作中か次の1件の制作費を確保する |
| 1 月初の計画 | 31 | `activity.lesson` | ボイトレの実施を決め、費用を払う |
| 1 月初の計画 | 32 | `activity.model3d` | 3Dを持つ費用を払う（D9） |
| 1 月初の計画 | 33 | `activity.peers` | 共有した出来事が `peers.distantMonths` ない仲間を疎遠にする（D19） |
| 月ごとの抽選・境界の出来事 | — | 定義 | 仲間の出来事（D19）と機会の出来事（D20）。同期・活動周年・設定上の誕生日は境界、ほかは月ごとの抽選 |
| 3 期間の進行 | 20 | `activity.period` | 名義の交代を反映（D17） → 時間と配分（レッスン → 企画 → 制作・配信・練習） → 制作と公開（有料の音声作品は試聴も） → 他の領域の公開物の取り込み（D18） → 配信（初配信・単発・記念・通常） → 再生・波・到達・登録・解除・常連 → 作品コメント → 販売本数 → 売上の集計 → 能力と疲労 → `activityHours`（`project` を含む）を書く |
| 4 結果の反映 | 10 | `activity.results` | 登録者と再生の節目、能力の刻み、疲労と見送りの出来事 |
| 5 週末 | 10 | `activity.week` | 週の寄与を渡し、公開物の今週の再生を先週へ送る |
| 6 月末 | 10 | `activity.settle` | 売上と受取の記入、月の集計を閉じる |
| 7 境界の出来事 | — | — | 同期・活動周年・設定上の誕生日の定義（D19、D20）。2つの選択は月ごとの抽選（D10） |
| `summary` | 10 | `activity.summary` | 結果の振り返りの「活動」の節（代表作3件、形式ごとの公開数、配信の回数、最高の登録者（名義が2つ以上なら名義ごとにも）、売上・受取・活動費・利益の合計、能力の変化） |

### D14: 画面には、作品カード・代表コメント・配信・負荷・収支・寄与・方針・能力の説明を読取りで渡す

| 項目 | 内容 |
|---|---|
| 決めたこと | 下の読取りを `view` に登録する。確定済みの状態だけを読み、写しを返す。文章は日本語で返す。表示用の乱数は `activity.comments` だけが使う。 |
| 理由 | 6.6（作品カード）、5.2・6.4（配信なし・特別配信）、8.1（レーダーの説明）、9.2（収支の区別）、6.5（推定寄与）を、画面が活動の状態の形を知らずに作れる（ARCHITECTURE D9）。 |
| 検討した他の案 | 画面が状態を直接読む案: ARCHITECTURE D9 が禁じる。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。仕様5.2、6.4〜6.6、8.1、9.2、18.3、19.5、ARCHITECTURE D9に基づく。 |

| 読取り | 引数 | 返すもの |
|---|---|---|
| `activity.works` | `{ sort, limit, offset, channelId? }`（sort は `recent`／`top`、limit は50まで。channelId は名義のチャンネルで、既定は今のチャンネル。D17） | 作品カード: id、チャンネルid、種類と題材の名前、番号、公開日（`YYYY-MM-DD`）、販売本数 `sold`（有料の音声作品だけ。ほかは null）、取り込んだ公開物を作った領域 `source`（なければ null）、状態（制作中なら進み具合0〜1）、今週・先週・累計の再生、作品コメント数、登録への寄与、話題化（バズ・再発見の日と種類）、コラボの相手の名前 `withPeer`（なければ null。D19） |
| `activity.work` | `{ id }` | 1件の詳細（上に加え、制作費、バズ・再発見の経過） |
| `activity.streams` | なし | 直近の配信: 日、種類、分数、平均同接、最高同接、配信コメント数。配信したことがなければ空と「配信なし」の文 |
| `activity.comments` | `{ target: 'stream', index }` か `{ target: 'release', id }` | `{ label, total, shown: [文], more }`。label は「配信コメント」か「作品コメント」。shown は `comments.maxShown`（配信5、作品3）まで。総数0なら shown は空 |
| `activity.load` | なし | 疲労（0〜100）、段階の名前（余裕あり／疲れ気味／限界に近い）、ペース、使える時間の係数 |
| `activity.money` | `{ ym? }` | 月ごと: 収入源ごと（広告・支援・音声作品の販売）の売上、本人受取、活動費の内訳、活動利益。人生の合計 |
| `activity.attribution` | `{ weekIndex }` | その週の寄与（源の名前、作品、出来事、直接／波及、量）と「ゲーム内の推定寄与」の注記 |
| `activity.policy` | なし | 形式、liveMode、距離感、ボイトレ、ペースと、変更の履歴（日と理由の文） |
| `activity.skillNotes` | なし | 8軸の名前（8.1の表の順）、主に反映する経験の説明、この人生で積んだ経験の時間。値そのものは核の `skills` の読取り |

### D15: 調整値は `params/activity.json` に、下の名前と値と由来で置く

| 項目 | 内容 |
|---|---|
| 決めたこと | ARCHITECTURE D11 の形で、下の表の値を置く。P-22 の値は `from` に `P-22 <グループ>.<キー>`、設計で足した値は `ACTIVITY D<n>` を書く。区分はすべて「仮置き」か「ゲーム設定」で、体験試験で変える値は `provisional: true`。P-22 の `time.restHoursPerDay`・`lifeHoursPerDay`、`money.childcareMonthlyYen`、`healthLeave` は生活の値なので置かない（ARCHITECTURE D11）。 |
| 理由 | AGENTS.md の「使う値は設計で選び、由来を書いて置く」を守る。P-22 の値は現実の人数・単価でないと明記されている（P-22冒頭）。 |
| 検討した他の案 | P-22 の JSON をそのまま読む案: AGENTS.md が禁じる。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。AGENTS.md、P-22、ARCHITECTURE D11に基づく。 |

| 名前 | 値 | 由来 | 暫定 |
|---|---|---|---|
| `formats.<形式>` | D1の表（作る種類の重み、制作・配信・練習の割合） | P-22 formats.*（`mixed` は ACTIVITY D1、`audio` は DREAM D13） | true |
| `kinds.<種類>` | D1の表（制作時間、制作費、到達の倍率、能力の重み。能力の重みは軸のidをキーにしたオブジェクトで、8軸すべてを書く） | P-22 formats.*（`short_video` は ERA D3、`asmr`・`voice_product`・`voice_trial`・`music_original` は DREAM D13。`shorts` の到達の倍率は遊んだ後の調整の利用者の決定。D1） | true |
| `audio.asmrFirst`、`audio.retake` | 5、`{ works: 3, chance: 0.3, extraHours: 4 }` | DREAM D13 | false、true |
| `sales.dailyBase`、`decayDays`、`tailRatio`、`priceYen`、`receiptShare` | 0.25、30、0.02、1100、0.6 | DREAM D13（`dailyBase` は遊んだ後の調整の利用者の決定） | `dailyBase` は false、ほかは true |
| `chat.participationByFormat` | `{ audio: 0.1 }` | DREAM D13（19.6、AT64） | true |
| `model3d.production` | `{ kinds: ['video', 'stream_video'], hoursFactor: 1.2, useCostYen: 3000 }` | ERA D4、仕様9.5 | true |
| `model3d.maintenanceYen` | 5000 | ERA D4、仕様9.5 | true |
| `themes.<種類>` | 題材の候補の id と名前（各3〜5。試聴は作品の表を使い、取り込んだ公開物は題材を持たない） | ACTIVITY D1（`asmr`・`voice_product` は DREAM D13） | false |
| `live.regularStreamShare` | 0.3 | ACTIVITY D1 | true |
| `stream.sessionHours` | `{ stream: 2, other: 3 }` | P-22 formats.*.streamSessionHours | true |
| `stream.preparationHours` | 1 | P-22 formats.*.streamPreparationHours | true |
| `stream.abilityWeights` | `{ gaming: 0.2, talk: 0.4, collaboration: 0.2, planning: 0.1, editing: 0.1 }`（ほかの軸は0） | P-22 formats.stream.abilityWeights | true |
| `time.distanceShare` | `{ hobby: 0.4, balanced: 0.7, career: 1.0 }` | ACTIVITY D2 | true |
| `time.calmPace` | 0.6 | ACTIVITY D2 | true |
| `time.fatiguePerHour`、`recoveryPerDay`、`fatigueLimit`、`maxFatigueReduction` | 0.3、1.5、100、0.8 | P-22 time | true |
| `ability.max`、`practiceGainPerHour`、`lessonGainPerHour` | 100、0.025、0.15 | P-22 ability | true |
| `ability.aptitudeBase` | 0.5 | ACTIVITY D8 | true |
| `lesson.monthlyCostYen`、`monthlyHours`、`axis` | 8000、4、`singing` | P-22 lesson | true |
| `discovery.dailyReach`、`qualityFloor`、`decayDays`、`tailRatio` | 55、0.4、28、0.025 | P-22 discovery | true |
| `discovery.rediscoveryAfterDays`、`rediscoveryDailyChance`、`rediscoveryMultiplier`、`variationMin`、`variationMax` | 21、0.0004、25、0.1、2 | P-22 discovery | true |
| `discovery.oldWorkDays`、`waveMaxDays` | 180、196 | ACTIVITY D4 | true |
| `buzz.chance`、`delayMinDays`、`delayMaxDays`、`multiplierMin`、`multiplierMax`、`decayDays`、`spillRatio` | 0.02、7、56、5、200、21、0.1 | ACTIVITY D4（EV29） | true |
| `audience.uniqueReachRatio`、`overlapRatio`、`subscribeRate`、`dailyChurnRate` | 0.55、0.35、0.025、0.0003 | P-22 audience | true |
| `audience.regularRetention`、`regularConversion`、`attendanceMin`、`attendanceMax`、`walkInMax`、`commentRate` | 0.995、0.02、0.1、0.7、8、0.008 | P-22 audience | true |
| `audience.supportBoost`、`supportScale`、`subscriberViewShare` | 0.5、1000、0.1 | ACTIVITY D4 | true |
| `stream.viewerPull`、`recentDays`、`walkInSubscribeRate`、`recentLimit` | 0.01、28、0.1、30 | ACTIVITY D5・D6 | true |
| `stream.special.walkInMultiplier`、`pullMultiplier`、`peakRatio` | 3、3、1.2 | ACTIVITY D6 | true |
| `chat.participation`、`postsPerMinute` | 0.3、0.15 | ACTIVITY D7（19.5の概念式の率） | true |
| `money.adYenPerView` | `{ video: 0.15, shorts: 0.015, music: 0.15, stream_video: 0.15, short_video: 0.05, asmr: 0.15, voice_trial: 0.15, music_original: 0.15 }` | P-22 money.adYenPerView（shorts は ACTIVITY D9、short_video は ERA D3、asmr・voice_trial・music_original は video と同じ値の仮置き。D18） | true |
| `money.supportYenPerViewerHour`、`receiptShare` | 1.5、0.8 | P-22 money | true |
| `milestones.subscribers` | [100, 1000, 10000, 100000, 500000, 1000000] | ACTIVITY D11（EV31。50万人は DREAM D13） | false |
| `milestones.releaseViews` | [10000, 100000, 1000000, 5000000, 10000000] | ACTIVITY D11（EV31。500万・1000万回は DREAM D13） | false |
| `skills.milestoneStep` | 20 | 仕様8.1の目盛り | false |
| `choices.videoToLive` | `monthlyChance` 0.02、`renotifyMonths` 24、`minMonthsSinceDebut` 3、`trialDelayMinDays` 7、`trialDelayMaxDays` 20、`prepCostYen` 5000 | ACTIVITY D10（付録A.1、4.4） | true |
| `choices.formatReview` | `monthlyChance` 0.01、`fatigueHigh` 60、`fatigueBoost` 20、`renotifyMonths` 24、`minMonthsSinceDebut` 12、`minMonthsSinceChange` 24、`calmRecoverFatigue` 30、`targets`（D10の表） | ACTIVITY D10（EV33、9.1） | true |
| `omakase.videoToLive`、`omakase.formatReview` | 選択肢の id（`formatReview` の形式の行き先は `to`）から規則 `{ base, lean, distance }` への表（OMAKASE D4 の表） | OMAKASE D4 | true |
| `events.fatigueFactorLow`、`fatigueQuietMonths` | 0.6、6 | ACTIVITY D11 | true |
| `comments.maxShown`、`concurrencyBuckets` | `{ stream: 5, release: 3 }`、[1, 5, 50, 500] | ACTIVITY D7・D14（18.3） | false |
| `comments.voiceMax`、`voiceShare` | 1、0.5 | CHARACTER D4（声の候補の表示の上限と割合） | true |
| `comments.impressionMax`、`impressionShare` | 1、0.3 | EXPRESSION D9（呼び名の候補の表示の上限と割合） | true |
| `limits.attributionEntries` | 8 | ACTIVITY D5 | false |
| `peers.max`、`peers.names`、`peers.distantMonths` | 6、`NM_F01`〜`NM_F12`（VF-01〜VF-12）、18 | CONTENT D3、D9 | false |
| `peers.dohki`、`peers.relay`、`peers.collab`、`peers.contest`、`peers.clip`、`peers.graduate` | D19 の表 | CONTENT D3、ACTIVITY D19 | true |
| `costume`、`anniversary.months`、`occasions`、`endurance` | D20 の表。`occasions.fanArtIntroduce` はファンアートを紹介する距離感（`balanced`、`career`） | CONTENT D4、ACTIVITY D20 | true（周年の月数は false） |

### D17: 名義が替わったら、前の名義の作品を残したまま、新しいチャンネルで0人から始める

| 項目 | 内容 |
|---|---|
| 決めたこと | 月初（段階1、番号30）と期間の進行（段階3、番号20）の始めに、核の今の名義 `ctx.persona.current()` が活動の `personaId` と違えば、名義の交代として扱う（ERA D8）。制作中の1件を取りやめ（器の状態 `cancelled`）、確保を戻し、`personaId` を今の名義にし、`channelId` を `null`、視聴者の値（登録者・繰越し・常連・直近の視聴）、直近の配信、週の寄与を0から始め、履歴に名義の変更を残す。疲労・能力・人生の合計・方針・制作の件数はそのまま続ける。今の名義が活動中で、そのチャンネルが開いたら（デビューの日）、そのチャンネルでデビューの公開物を出す（形式が `stream` なら初配信を予定にする。D3）。前の名義の作品は器と活動の状態に残し、再生・登録・波及を計算しない。 |
| 理由 | 名義ごとに別のチャンネル（ERA D8）なので、登録者と常連は引き継がない。中の人の能力と疲れは人に付くので続ける。前の名義の作品を消さないので、振り返りで名義ごとの数を出せる。 |
| 検討した他の案 | 前の名義の作品の再生を計算し続ける案: 終わった名義のチャンネルの登録者が増減し、名義の終了（6.4）と合わない。作りかけを新しい名義で仕上げる案: 新しい名義の最初の公開がデビューの公開物でなくなる。 |
| 決めた人・日付 | Claude（vtl2-era）、2026-11-24。ERA D8、仕様2.1、6.4に基づく。 |

- 後継の名義のデビュー前は、時間を使わず（D2）、疲労だけが抜ける。
- 作品カード（`activity.works`）は名義のチャンネルごとに出す。既定は今のチャンネルで、前の名義のチャンネルも id で選べる（D14）。結果の振り返りの最高の登録者は、名義が2つ以上なら名義ごとにも出す（D13）。

### D18: 録音のASMR・音声作品は形式 `audio` で作り、販売本数を再生と別に数え、他の領域が公開した公開物を取り込み、企画の時間を回す

| 項目 | 内容 |
|---|---|
| 決めたこと | DREAM D13 と D10 の活動の部分を次のように作る。形式 `audio`（表示名「ASMR・音声作品」）は、今のチャンネルで公開した `asmr` が `audio.asmrFirst`（5）件に満たない間は `asmr` だけを作り、その後は `asmr` 0.8、`voice_product` 0.2 の重みで選ぶ。今のチャンネルの最初の `audio.retake.works`（3）件の `asmr` の制作を始める日に、確率 `chance`（0.3）で録り直しを決め（キー `activity\|retake\|<制作の番号>`）、制作時間に `extraHours`（4）を足し、中の人の非公開の出来事 `activity.asmr.retake` を残す。`voice_product` を公開した日に、同じ番号・題材・品質の `voice_trial` を同じ日に作って公開する（費用0。公開の出来事は作品の出来事に結び付け、新しく記録しない）。`voice_product` は再生・バズ・再発見を計算せず、販売本数を `sales.js` で求める: 公開からの日数 a の日の期待本数 `sb × (e^(−a/sales.decayDays) + sales.tailRatio)`、`sb = sales.dailyBase × 品質 × 偶然の幅 × 支持`（公開の日に固定）。期間の和は閉じた式で実数の累計に足し、その整数部分を本数にする。増えた本数 × `sales.priceYen` を月の売上 `voice` に足す。そのチャンネルで初めて売れた期間の最後の日に `activity.sales.first`（公開、代表の発言あり）を記録する。他の領域が今のチャンネルに公開した公開物（`data.source` が活動以外の領域の id）は、期間の進行の中で作品に加え（取り込み）、公開の日を公開日、`data.eventId` を公開の出来事、`data.title` を題にして、同じ式で再生・登録・コメント・広告を計算する。番号と題材は持たない（null）。名義の配信の状態と同接は変えない。夢の領域の `projectDemand` は、レッスンの後の残りの範囲で企画に回し（`activityHours.project`）、企画ごとの求めた時間の比で、その能力の重みに経験として配る。配信コメントの参加率は形式ごとの `chat.participationByFormat`（`audio` は0.1）で、ない形式は `chat.participation`。 |
| 理由 | DREAM D13 の決めたこと（29.1〜29.3、5.5、19.6、AT62〜AT65）と、D10 の「企画の時間を活動の時間の中から取る」。販売本数を再生と別の値にすれば、再生の欄を販売で置き換えない（5.5、AT63）。取り込みを活動の中に置けば、他の領域の公開物も、作品カード・寄与・週の再生・節目を今の作品と同じ仕組みで扱え、公演の外部配信の視聴者を同接に混ぜない（AT47）。 |
| 検討した他の案 | 試聴に自分の公開の出来事を記録する案: 有料の作品1件ごとに同じ日の出来事が2つ並ぶ。取り込みのたびに器の公開物を全部読む案: 公開物の多い人生で期間ごとの計算が重くなる。片付いた位置 `adoptFrom` から読めば、作りかけの公開物の後だけを読む。販売の受取に所属先の契約の割合を使う案: 販売の場の取り分は所属と別の割合（DREAM D13 の `sales.receiptShare`）なので混ぜない。 |
| 決めた人・日付 | Claude（vtl2-dream）、2026-11-24。DREAM D10、D13、仕様5.5、19.6、29.1〜29.5、AT47、AT62〜AT65に基づく。値は DREAM D17 と D15 の表の仮置き。 |

- 取り込みの時機: 他の領域は、期間の進行の番号20より前（夢の領域は15〜19）に、その期間の日で公開する。後の段階で公開した分は次の期間に取り込み、取り込む前の日の再生は数えない。前の名義のチャンネルの公開物は取り込まない（D17）。
- 聞く作品（`asmr`、`voice_trial`）の代表の発言は「見てくれて」ではなく「聞いてくれて」と言う。有料の音声作品の公開の文は「…を販売し、試聴も公開した」。
- 販売本数は作品カード（`sold`）と結果の振り返りの「有料の音声作品の販売（本）」に出し、週の再生と寄与に入れない。

### D19: 仲間は名義ごとに少人数を活動の状態に持ち、出来事の記録に仲間の引数を付けて、関係の連鎖を記録の列で示す

| 項目 | 内容 |
|---|---|
| 決めたこと | 内容の拡張の設計（CONTENT D3、D5、D9）を活動で実装する。仲間（`peers`）は名義に属し、1つの名義で `peers.max`（6人）まで。名前は名前の台帳のテスト用のID（`peers.names`、種類 `peer_name`）を、まだ使っていないものから順に使う。仲間の出来事はそれぞれ自分の定義（下の表）で起こし、記録の引数に `peerId`・`peer`（名前）・`peerKind`（`creator`／`clipper`）を付ける（1つの記録に仲間は1人。生活の後日談が読む。LIFE D16）。関係の連鎖（出会い、共有した出来事、疎遠、再会、卒業の見送り）は、状態に出来事のidを重ねて持たず、核の出来事の記録（`args.peerId`）から数える。コラボは、生配信をする人は次の定期の配信（`streams.recent` の `with`）、しない人は次に公開する作品（公開物の `works` の `with`。デビューと取り込みの作品は除く）を仲間とのものにし、作品カードに相手の名前（`withPeer`）を出す。仲間の出来事は登録者・再生・同接を変えない。結果の振り返りに節「仲間との関係」（番号11）を足し、仲間1人を1行（出会い方、コラボ・リレー・大会・企画・切り抜きの回数、今の状態）で書く。仲間がいない人生でもこの節を出し、「この人生では、繰り返し一緒に活動する仲間はいなかった。」と書く（核は登録した節を必ず出す）。名義が替わったら、前の名義の仲間は器に残し（結果の節で名義ごとに分けて書く）、新しい名義は同期の判定からやり直す。 |
| 理由 | CONTENT D3、D5、D6 と、活動の領域が他の領域の状態を読まない決まり（ARCHITECTURE D1）。連鎖を記録から数えれば、状態に同じ事実を2度持たずに済む（定義の `apply` の中では記録のidがまだない）。 |
| 検討した他の案 | 仲間ごとに出来事のidの列を状態に持つ案（CONTENT D3 の欄の案）: `apply` の後でidを取りに行く処理が要り、記録と状態の二重になる。仲間がいない人生では節を出さない案（CONTENT D5）: 核が登録した節を必ず出すので、空の節になる。 |
| 決めた人・日付 | Claude（vtl2-era）、2026-11-24。CONTENT D3、D5、D6、D9、LIFE D16、ARCHITECTURE D1 に基づく。 |

| 定義 | EV | 起こり方 | 条件 | 効果 |
|---|---|---|---|---|
| `activity.peer.dohki` | EV15（同期） | 境界（名義ごとに1回） | 名義のデビューの後の最初の境界 | デビューのときの所属が小なら1人、中・大なら2人（`peers.dohki`、親しさ40）。所属がなければ作らない |
| `activity.peer.relay` | EV71 | 月0.03 | 活動中 | 半分の確率で新しい仲間（親しさ25）、ほかは仲間と一緒（親しさ＋5） |
| `activity.peer.collab` | EV05 | 月0.06×形式の倍率 | 活動中で、活動中か疎遠の活動者の仲間がいる | 親しさの重みで相手を選ぶ（疎遠は×0.3）。親しさ＋8、疎遠なら活動に戻す。その仲間との最初のコラボは「はじめて」、2回目からで疎遠だったら「久しぶり」で、どちらも発言を付ける |
| `activity.peer.contest` | EV11 | 月0.02 | 活動中で、ゲームの技術40以上 | 生配信をしない人は動画で参加（配信を始めさせない）。3割の確率で新しい仲間（親しさ20）、ほかは仲間と一緒（親しさ＋3）。勝敗・順位を書かない |
| `activity.peer.clip` | EV06 | 月0.05 | 活動中で、再生1万回以上の公開済みの作品か、直近の配信で同接50以上の回がある | 切り抜きの投稿者（名義に1人、親しさ10）が、再生の多さの重みで選んだ作品か配信の切り抜きを作る（親しさ＋3）。未公開の収録・私的な会話を元にしない（AT79） |
| `activity.peer.graduate` | EV90 | 月 1−(1−0.006)^人数 | 出会って24か月以上の活動中の活動者の仲間がいる | 1人が卒業し、最後の配信を見送った記録（発言を付ける）。その仲間は以後コラボの相手にならない |
| （月初の更新、番号33） | — | — | 共有した出来事が18か月ない活動中の活動者の仲間 | 疎遠にする（記録しない） |

### D20: 活動の機会の出来事は、既存の計算を使い、記録はそれぞれの文で、代表の発言だけを付ける

| 項目 | 内容 |
|---|---|
| 決めたこと | CONTENT D4 の出来事を活動で実装する（下の表）。お披露目・耐久配信の特別配信は、定期の配信の次の回を記念配信と同じ計算の特別な回（`occasion`）にするだけで、記録は出来事の側の文にし、`activity.stream.special`（登録者の節目）の記録を作らない。キャラ設定から決まる値（設定上の誕生日 `birthday` と、ファンアートのタグ `fanArtTag`）は、人物が解いて最初の名義は開始設定の `runSetup.characterFacts`、後継の名義は名義の器の `settings.characterFacts` に置き（PERSON D8）、活動はそれを読むだけで書き換えない（人物の調整値もキャラ設定の候補IDも読まない）。キャラ設定から決まる出来事（設定上の誕生日とファンアート）は記録だけで、計算の値を変えない（AT105）: 誕生日は予定に入れず境界の出来事にし、記録は誕生日から7日以内の最初の暦の境界（週の始まり・月の始まり）の日になる（誕生日の日から最大6日後）。生配信をする人の誕生日は「記念の配信」の記録で、配信の計算は通常の配信のまま（特別な回にしない）。ファンアートの抽選と予定の日はタグの有無によらず同じにし、タグのない名義では記録しない。 |
| 理由 | CONTENT D4（既存の計算、新しい人気の経路を作らない、代表の発言だけ）と、統括の確認（記録の文を分ける、発言は ACTIVITY D11 のとおり代表の記録だけ）。AT105（仕様34.4、34.12）: キャラ設定だけを変えた人生どうしで、能力・登録者・再生・同接・コメント総数・収支・夢の判定が一致する。予定の日は期間の区切りになり、区切りの日が変わると計算の値が少し変わるので、キャラ設定で区切りの日を変えない。 |
| 検討した他の案 | 誕生日をその日の予定にし、生配信の人はその誕生日を特別な回にする案（CONTENT D4 の書き方のまま）: 誕生日の日付で期間の区切りと特別な回の時期が変わり、キャラ設定の違いで登録者・収支・技術が変わる（2つの人生で測って変わった）。ファンアートをタグのある名義だけで抽選する案: タグの有無で予定の日（期間の区切り）が変わり、同じく計算の値が変わる。誕生日を活動の調整値に写す案: 人物の候補の値を2か所に持つことになり、片方だけ直すと食い違う。 |
| 決めた人・日付 | Claude（vtl2-era）、2026-11-24。CONTENT D4、ACTIVITY D11、PERSON D8、AT105（仕様34.4、34.12）に基づく。統括が確認した。 |

| 定義 | EV | 起こり方 | 条件 | 効果と発言 |
|---|---|---|---|---|
| `activity.costume` | EV09 | 月0.08 | 活動中で、デビューか前の衣装から10か月以上 | 費用3万円から所属の支援を引いた額を任意の支出（種類 `costume`）で払い、払えなければ起こさない。生配信をする人はお披露目を特別な回にする。発言は名義の最初の衣装だけ |
| `activity.anniversary` | EV76 | 境界（各1回） | 名義のデビューから12・36・60・120か月（活動中か休止中） | 作品の数とその時の登録者を添えた記録。発言は毎回 |
| `activity.birthday` | EV74 | 境界（毎年1回） | 名義の `characterFacts.birthday` があり、誕生日から7日以内の最初の境界で活動中（2月29日はうるう年でない年は2月28日から数える） | 生配信をする人は記念の配信、しない人は記念の投稿の記録（計算は変えない）。記録の日は誕生日の後の境界なので、文に誕生日の月日を添える（「設定上の誕生日（9月23日）を記念して、投稿をした」）。発言は名義の最初の誕生日だけ |
| `activity.selfIntro` | EV68 | 月0.4（名義ごとに1回） | デビューから3か月以内 | 発言で、決めている項目（ファンネーム、推しマーク）だけを答える |
| `activity.motifProject` | EV70 | 月0.01 | 名義のキャラ設定に種族がある | 仲間がいれば仲間とのリレーとして、リレー企画（EV71）と同じ `peers.relay.gain`（5）だけ親しさを足す（OMAKASE D8）。発言なし |
| `activity.fanArt` | EV92 | 月0.04 | 活動中で登録者300人以上（抽選はタグの有無によらない）。記録は `characterFacts.fanArtTag` のある名義だけ | 届いた記録。紹介するかは活動との距離感の方針で決め、`occasions.fanArtIntroduce`（本業と両立・専業志向）なら紹介し、趣味なら紹介しない。発言は名義の最初の1回だけ |
| `activity.endurance` | EV81 | 月0.02 | 定期的に配信する人で、疲労が上限の3割以下、前の月に使えた時間が40時間以上 | 次の定期の配信を特別な回にし、疲労＋20。睡眠を削ったことを称えない。発言は名義の最初の1回だけ |
| `activity.advice` | EV83 | 月0.01 | 活動中で、配信・動画・複合型 | 記録だけ（相談の中身と助言を書かない）。発言なし |

### D16: 活動の試験は、割り当てられたATを計算と表示の試験で確かめ、動画だけと配信の人生を画面なしで最後まで通す

| 項目 | 内容 |
|---|---|
| 決めたこと | `test/activity/` に下の試験を置く。核の補助（`makeGame`、`runToEnd`、`withPeriodSlot`、`stateHash`、試験用の仮の領域）を使い、生活と人物は試験用の仮の領域（`timeBudget` を決まった値で書く生活、決まった開始設定を返す人物）で置き換える。実際の3領域をつないだ通し試験は核の統合の作業（ARCHITECTURE D12）が持つ。 |
| 理由 | 生活と人物の実装を待たずに、活動の計算と受入条件を確かめられる。ATの名前の付け方は ARCHITECTURE D12 に従う。 |
| 検討した他の案 | 通し試験だけで確かめる案: 全領域がそろうまで活動の誤りが見つからない。 |
| 決めた人・日付 | Claude（vtl-activity）、2026-11-18。ARCHITECTURE D12、仕様22章に基づく。 |

| 試験の名前 | 確かめること |
|---|---|
| `AT09: …` | ボイトレが毎月続く。資金が足りない月（仮の生活で資金を少なくする）は見送りの出来事が出て方針は残り、次に払える月に再開する。資金は負にならず、活動の台帳の記入に借入はなく、活動は仕事・居住を変えない |
| `AT25: …` | 週の寄与の和（載せた分＋other）が G と週の再生にちょうど一致する。バズ・再発見・公開の出来事のidが対象の週の寄与に付く。波及は1回だけ数える |
| `AT27: …` | バズと再発見が起きる値（試験用の調整値）で、初動・バズ・再発見が別の源として再生と登録の寄与に現れ、起きる週が公開週と別になる |
| `AT28: …` | 配信開始で `keep` を選ぶと liveMode=off のまま投稿が続く。`trial` は固定した日に1回だけ配信し、その週の C が出て、以後の週は null に戻る。liveMode の履歴に off→one_off→off が残る |
| `AT30（一部）: …` | 同じ分数・参加率で同接が多いほど配信コメントの期待量が多い。配信しない週は配信コメント0で、`activity.comments` は配信の文面を返さない |
| `AT31: …` | 動画だけの人生で全週 C=null、作品コメントは増え、配信コメントは全週0。読取りの label が「作品コメント」 |
| `AT39: …`、`AT145: …` | コメントの候補の全文に禁止語（交際・恋人・結婚・子供・別れ・住所・上京・引越・勤務先・本名 など）がない。非公開の生活の出来事（交際、上京、結婚、子供、別れ）を記録に足した状態と足さない状態で、同じ表示用の乱数の `activity.comments` が同じ文を返す |
| `activity: 動画だけの人生が最後まで進む` | 形式 video・liveMode off の開始設定で RESULT まで進み、全週の C が null、作品が公開され、登録者が整数で S の式を満たす（受入条件1行目、2行目） |
| `activity: 配信の人生が最後まで進む` | 形式 stream で RESULT まで進み、配信した週の C が数で、特別配信の最高同接は通常の平均と別。視聴者0の配信の週は C=0（受入条件1行目、2行目） |
| `activity: 人気と能力を直結させない` | 品質が0.4〜1.0に収まる。同じ能力の2作品の再生が偶然の幅とバズで大きく違い得る。能力の高い作品が低い作品より再生が少ない例が固定seedで起きる（受入条件3行目） |
| `activity: 売上・受取・活動費・利益を分ける` | 月末に売上（現金でない）と受取（現金）が収入源ごとに別に記入され、受取＝切捨て(売上×0.8)。利益は読取りで受取−活動費（受入条件3行目） |
| `activity: 再生は期間の分け方で変わらない` | 同じ公開物の集合について、期間を1日ずつに分けた計算と7日ずつに分けた計算で、公開物ごとの累計再生（実数の誤差の範囲）と再発見・バズの日が一致する（日ごとの式と、再発見の日を幾何分布で引く決まり） |
| `activity: 状態の検査` | `slice.validate` が負数・非数・器にない公開物id・上限超えを拒む |
| `activity: 発見の基準に普及・3Dの表現・所属の宣伝の倍率が掛かり、…` | 年代と所属の倍率（D4）と、3Dと支援による制作の時間と費用（D3）を、世界の値の組で確かめる |
| `AT11（一部）: …` | Shorts の解禁の前から短尺の形式の人は短い動画を公開し、解禁の日から Shorts を作る。形式は変わらない |
| `activity: 大きな事務所の専属では、…` | 制作費の8割を事務所が持ち（3Dの提供の後は使う費用も）、受取は売上の半分になる |
| `AT62: …`〜`AT65: …`（`audio.test.js`） | 録音ASMRだけの人生が同接 null のまま結果まで進み、作品コメントが出る。再生・試聴の再生・販売本数が別の値で、販売は月末に売上と受取（×0.6）になる。ASMRの配信の参加率が低く、同じ形式では同接に比例する。8軸のままで、ASMRを歌唱だけで評価しない |
| `取り込みとAT47（一部）: …`、`企画の時間: …`、`形式の見直しの行き先に音声作品があり、…` | 他の領域の公開物を作品に加えて再生と登録を計算し、同接・配信の状態を変えない。企画の時間を回しても活動の合計の時間と疲労は同じで、求めた重みで能力が伸びる。`to_audio` で移ると asmr から作り、regular の人は配信を続ける |
| `AT29（一部）: …` | 初めから3Dの動画の人は動画の公開でデビューし、3Dの制作の費用と、月ごとの持つ費用を払う |
| `activity: 名義が替わると…` | 作りかけを取りやめて確保を戻し、新しいチャンネルで0人から始め、デビューの日に公開し、前の作品は伸びない。振り返りに名義ごとの最高の登録者が出る。保存と読込みが通る |
| `activity: 一括試行` | 固定seedの人物（動画・Shorts・音楽・配信・複合型）を各数十周し、最後の登録者・同接・再生・受取の分布を出力する（合否には使わない。調整の記録。20.3、20.5） |

## 他の領域から受け取るもの

人物（`setup.person`、`setup.runSetup`。開始時に凍結）:

| 欄 | 使い方 | 無いとき |
|---|---|---|
| `runSetup.persona.format` | 初期の形式（`video`／`shorts`／`music`／`stream`。`mixed` も受け付ける） | 必須 |
| `runSetup.persona.liveMode` | 初期の liveMode（`off`／`regular`。`one_off` は受け付けない） | 必須 |
| `runSetup.policy.distance` | 使う時間の割合。値は人物の設計と同じ、4.1の3つ（趣味 `hobby`、本業と両立 `balanced`、将来は専業志向 `career`）。QS1は `hobby` と `balanced` だけを作るが、3つとも受け付ける | 必須 |
| `runSetup.policy.voiceTraining` | ボイトレの継続（真偽） | 必須 |
| `runSetup.characterFacts`（後継の名義は名義の器の `settings.characterFacts`） | `{ birthday: 'MM-DD'｜null, fanArtTag: 文字列｜null }`。設定上の誕生日とファンアートの出来事の条件（D20。記録だけで計算に使わない） | 誕生日とファンアートの記録を作らない |
| `person.aptitude` | 8軸の適性0〜1（能力の伸びの係数。表示しない）。核の軸のid（`singing`、`drawing`、`dance`、`gaming`、`talk`、`collaboration`、`planning`、`editing`。ARCHITECTURE D3）をキーにしたオブジェクトで読む | 係数1 |

- 開始の日（`run.startDate`）と初期能力（器の `skills`）は核が開始設定から写したものを読む。初期能力（`person.skillsInitial`）も器の能力も、上と同じ軸のidをキーにしたオブジェクトで、並びの位置では読まない。
- 活動は、題材（`runSetup.topics`）、見た目の外見（`appearance`）、基本気質、キャラ設定（CharacterProfile と characterFacts）を計算に使わない。キャラ設定と基本気質で能力・人気・収支が変わらない（21.8の2つ目、R36）。所属と3Dの有無は、下の年代の世界の値から読む。

年代（世界の値 `ctx.world.at(日, 名義id)`。ERA D2〜D6）:

| 欄 | 使い方 |
|---|---|
| `unlocked.shorts` | Shorts を作れるか（D1） |
| `spread.reach`、`spread.model3dVideo` | 公開の日の発見の基準の倍率（D4） |
| `spread.rediscovery`、`spread.spill` | 再発見の確率と波及の量の倍率（D4） |
| `spread.walkIn` | 配信の通りすがりの倍率（D6） |
| `spread.liveStart` | 配信を始めるかの選択の確率の倍率（D10） |
| `persona.model.mode` | 3Dの制作の時間と費用（D3）、3Dの表現（D4）、3Dを持つ費用（D9） |
| `persona.agency`、`persona.support` | 所属の宣伝（D4）、制作費と3Dの費用の支援（D3、D9）、受取の割合（D9） |

名義（核）: `ctx.persona.current()`（今の名義。D17）、名義の `status` と `channelId`。

公開表現（核の出来事の記録。表示の読取りだけ）: 領域 `expression`・textKey `expression.nickname` の公開の記録の `args.personaId`、`args.word` と日付（代表コメントの呼び名の候補。D7、EXPRESSION D9）。計算には使わない。

生活（期間の受け渡し欄、period 10〜19 で書く）:

| 欄 | 使い方 |
|---|---|
| `ctx.period.timeBudget.availableHours` | 期間 `[from, to)` の合計で、本業・通学、ケア、生活、休養を引いた残りの時間（0以上の数）。活動が使う時間の上限で、これを超えない。欄が `null` なら0 |

- `timeBudget` のほかの欄（日ごとの内訳、配信の候補時間帯、休止の印、首都圏の印など）は v0.1.0 の活動の計算では読まない。配信の候補時間帯（AT147）は生活が持つ。
- 名義の状態（休止・終了）は核の器（生活が核の関数で変える）を読む。休止の間は制作・公開・配信・練習・ボイトレをせず、公開済みの作品の再生は続く。復帰後は通常どおりに戻り、復帰後のペースの違いは生活が渡す空き時間だけで表れる。

## 他の領域と核に渡すもの

- 生活へ: `ctx.period.activityHours = { total, production, stream, practice, lesson }`（期間に使った時間）。仲間の出来事の記録の引数 `peerId`・`peer`・`peerKind` と、卒業の見送りの textKey `activity.peer.graduate`（後日談の仲間のカード。LIFE D16、D19）。
- 画面へ: D14 の読取りと、D11 の出来事の文章。

核に求めるもの（核の作業2「状態と境界の進行を作る」で用意されることを前提にする。名前が違えば実装で合わせ、足りないものは統括に伝える）:

| 求めるもの | 使う場所 |
|---|---|
| `slice.init` の引数で、器の公開物の作成・公開、乱数、調整値を使える | デビュー（D3） |
| 名義の liveMode と形式を理由付きで変え、履歴を残す関数 | D10 |
| 公開物の作成（`in_production`）、公開（日付）、累計（再生・コメント・登録の寄与）への加算 | D3〜D5、D7 |
| 能力の器への加算 | D8 |
| `ctx.metrics.add` の欄: `newSubscribers`、`unsubscribers`、`regularStreamMinutes`、`regularViewerMinutes`、`videoViews`、`liveChatCount`、`workCommentCount`。特別配信の最高同接は最大値で集める欄。週の `attribution` を週末（段階5の番号10）に渡す手段 | D5〜D7 |
| 台帳: 確保（キー付き、全額か0）、確保分からの支払い、確保分を除いた使える額、全額払えるときだけ払う任意の支出、現金でない売上の記入、現金の受取の記入 | D3、D8、D9 |
| 定義の抽選を通さない出来事の記録（`ctx.events.record`。記録のidを返す） | D11、D5 |
| 表示用の乱数を `view` の build に渡す | D7、D14 |
| 月ごとの抽選の出来事の重みに関数を使える | D10 |

## 影響範囲

- 新しく作るのは活動の持ち物（ARCHITECTURE D1）だけ: `src/activity/`、`params/activity.json`、`test/activity/`、この文書。核・人物・生活・画面のファイルは編集しない。
- 核の器と週の記録・台帳の欄の使い方は「他の領域と核に渡すもの」の表のとおり。核に足りないものがあれば、活動は核を直さず、メモに書いて統括に伝える。
- 人物の開始設定の欄名は人物の設計（PERSON.md）の「他の領域に渡すもの」と合わせる。生活の `timeBudget` の欄名は生活の設計（LIFE.md）と合わせる。
- 保存の大きさ: 公開物が多い人生（Shortsだけの専業志向で千数百件）で活動の状態が数百KBになり得る。核の統合の作業が測る保存の大きさの中で確かめる。
- 運用のEXE、設定、platformの保存先、他のプロジェクトには触れない。
- モデルへの影響: なし（ゲームのrepoの設計で、GR・WC・agent-invokerの状態と遷移を変えない）。

## 未決事項

| 論点 | 選択肢と推奨 | 決める人 | 決めるために必要なこと |
|---|---|---|---|
| 配信のアーカイブを公開物として再生を数えるか | 推奨: 後の版で、アーカイブの再生を配信ごとの集計で持つ形を検討する | 後の版の設計 | 配信の多い人生の保存の大きさと計算時間 |
| 調整値の水準（典型的な人生の登録者・同接・収支の規模） | P-22 の値と設計の仮置きで始め、一括試行の分布を記録する。推奨: 体験試験で利用者が見てから変える | 利用者（体験試験） | 一括試行の分布、体験試験 |
| 方針の画面からの配信開始の検討と日常の方針の変更（4.4、queuePolicyChange） | 後の版。核の操作の表（ARCHITECTURE D9）に足す | 後の版の設計 | 画面の設計 |
| 公開した私生活への視聴者の反応 | 公開表現と印象（21.7）の版で足す | 後の版の設計 | 公開範囲と印象の設計 |
| 生活が疲労を使うか（健康の出来事など） | 使うなら、核に受け渡し欄か器を足す（活動は `activityHours` だけを渡す）。生活の設計で決める | 生活の設計のセッションと統括 | 生活の設計 |

## 実装と確認

設計の採用後に起票する活動の実装work（1つのworkは1つのまとまった変更）:

| 順 | work（題名の案） | 中身 | 先に要るもの | 試験（AT） |
|---|---|---|---|---|
| 1 | 活動の計算を作る | D1〜D13、D15: 形式と時間、疲労、制作と公開、デビュー、再生と波、登録と解除、寄与、配信と同接、作品・配信コメントの総数、能力とボイトレ、売上・受取・活動費、2つの重大選択、派生の出来事、状態の初期化と検査、`params/activity.json`、出来事と選択の文章 | 核の作業2（状態と境界の進行）の採用、この設計の採用 | AT09、AT25、AT27、AT28、AT30（一部: 期待量）、AT31（計算）、受入条件の試験、期間の分け方、状態の検査、一括試行 |
| 2 | 活動の表示用の読取りとコメントの文面を作る | D7 の代表コメントの候補と選び方、D14 の読取り、D13 の結果の振り返りの節 | 1 | AT30（一部: 配信なしで文面なし）、AT31（label）、AT39、AT145 |

- 確認の方法: 各workの作業場所の直下で `node --test` がすべて通る。skipがあれば数と理由を報告に書く。work 1 は一括試行の分布（形式ごとの最後の登録者・同接・再生・受取の分位）と、1つの人生の所要時間を報告に書く。
- 設計の文書の確認（このwork）: 文書を通して読み、goalの受入条件の各行が満たされる場所を確かめた。1行目（動画だけと配信の人生が画面なしで最後まで進む）は work 1 の2つの通しの試験と、核の統合の作業（AT26、AT91）。2行目（配信していない期間の同接を0と区別）は D6 と work 1 の AT31・配信の人生の試験。3行目（人気と能力を直結させず、収入と利益を分ける）は D4・D8・D9 と work 1 の2つの試験。

- 内容の拡張 work 1（D19、D20）: `node --test` がすべて通る。人生100回（答えを固定した選び方）の比較で、選択の回数はほぼ変わらず（6.16 → 6.15）、Vの出来事は1人生 826 → 875件、仲間は1人生 4.5人、設定上の誕生日の記録は1人生 13.9件（発言 1.2件）、ファンアートは1人生 2.6件（紹介 1.5件。タグのある人生は100回のうち47回）、計算の時間は 1人生 408 → 427ms。キャラ設定だけを変えた2つの人生で、AT105 の数値と、誕生日とファンアートの記録を除いた状態が一致する（`test/integration/character.test.js`）。実際の人生の発言と文を通して読んで確かめた（最初のコラボは「はじめて」、疎遠からの2回目以降は「久しぶり」、切り抜きの元は再生の多さの重みで選ぶ）。

## 実装への引き継ぎ

- 変更するファイルと関数（このrepo。すべて新規、`src/activity/index.js` と `params/activity.json` は核が作った空の入口を書き換える）:
  - work 1: `src/activity/index.js`（`register`: slice、planner 30・31、processor period 20・afterPeriod 10・weekClose 10・monthClose 10、eventDef 2件、choice 2件、text）、`src/activity/state.js`（`initSlice`、`validateSlice`）、`src/activity/formats.js`（形式と種類の表、`nextKind`、`sharesFor`、Shortsの年の条件）、`src/activity/time.js`（`allocateHours`、`updateFatigue`）、`src/activity/production.js`（`reserveBudget`、`advanceProduction`、`publish`、`debut`）、`src/activity/audience.js`（`releaseFactors`、`viewsInPeriod`（等比級数の閉じた式）、`drawRediscovery`、`reachAndSubscribers`、`allocateLargestRemainder`、`churn`）、`src/activity/streams.js`（`runStreams`、`expectedChat`、`regularsDecay`）、`src/activity/growth.js`（`applyExperience`、`lessonPlan`、`lessonGain`）、`src/activity/money.js`（`accumulateSales`、`settleMonth`）、`src/activity/choices.js`（`videoToLive`、`formatReview` の eligible・build・apply）、`src/activity/events.js`（派生の出来事と節目）、`src/activity/text.js`（出来事と選択の文章）、`params/activity.json`、`test/activity/*.test.js`、`test/activity/batch.js`（一括試行。`node --test` は `test/` の下の全部の js を読むので、環境変数 `VTL_BATCH=1` のときだけ試験を登録し、ふだんの実行では何もしない）。
  - work 2: `src/activity/views.js`（D14 の読取り）、`src/activity/comments.js`（文面の候補、段階の分け方、表示用の乱数での選び方）、`src/activity/summary.js`、`test/activity/views.test.js`、`test/activity/comments.test.js`。
  - 内容の拡張 work 1（D19、D20）: `src/activity/peers.js`、`src/activity/occasions.js`（新規）、`src/activity/index.js`（planner 33、定義、結果の節11）、`src/activity/state.js`、`src/activity/persona.js`、`src/activity/streams.js`（`occasion` の回とコラボ配信）、`src/activity/production.js`（コラボ作品）、`src/activity/views.js`（`withPeer`）、`src/activity/text.js`、`src/activity/lines.js`、`params/activity.json`、`names/ledger.json`（`peer_name`）、`test/activity/peers.test.js`、`test/activity/occasions.test.js`、`test/activity/lines.test.js`。
  - 年代と名義の交代: `src/activity/era.js`（`eraReach`、`productionSpec`、`ownCost`）、`src/activity/persona.js`（`syncPersona`）、`src/activity/money.js`（`planModel`）、`test/activity/era.test.js`。
  - 指数・対数・べき乗は核の `src/core/detmath.js`、乱数は `ctx.rng`（`uniform`、`chance`、`weighted`、`stream`）、日付は `src/core/calendar.js` を使う。`Math.exp` などは使わない（核の規則の試験が検査する）。
- 確認のコマンド: WCの作業場所の直下で `node --test`。全件が通り、失敗0件で通ったと判断する。work 1 はあわせて `VTL_BATCH=1 node --test test/activity/batch.js` を実行し、出力した分布を報告に写す。
- 受入条件の確認方法:
  - 動画だけの人生と配信の人生が画面なしで最後まで進む: work 1 の `activity: 動画だけの人生が最後まで進む` と `activity: 配信の人生が最後まで進む`、核の統合の作業の AT26・AT91。
  - 配信していない期間の同接を0と区別して記録する: work 1 の `AT31` と `activity: 配信の人生が最後まで進む`（視聴者0の配信の週は C=0）。
  - 人気と能力を直結させず、収入と利益を分けている: work 1 の `activity: 人気と能力を直結させない` と `activity: 売上・受取・活動費・利益を分ける`。
- 実装で触らないもの: `docs/spec/`、核・人物・生活・画面のファイル（ARCHITECTURE D1）、mainの置き場所とリリースの専用worktree、運用のEXE・設定・platformの保存先。
