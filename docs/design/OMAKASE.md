# 重大な選択のおまかせ

## 目的と受入条件

- 実現すること（対応するgoalの目的）: 仕様の21.8の3つ目と33.7節。重大な選択を、本人の気質と方針で自動で決めて進められるようにする。対象の範囲は設計で決める（23.8の未決事項）。設定を生かした企画（EV70など）の効果が同じ種類の企画と同じであることの確認を含む。
- 受入条件（goalの受入条件と同じ内容）:
  - 重大な選択のおまかせは初めは切ってあり、入れても対象外の選択では止まる
  - おまかせの決定は理由つきで記録に残り、同じseedで自分が同じ選択肢を選んだときと結果が一致する（有利・不利の補正がない）
  - 設定を生かした企画の効果が同じ種類の企画と同じで、種族や一人称ごとの補正がない
  - おまかせを入れたときと切ったときの、一周で止まる回数を測って報告している

## 背景と問題

v0.2.0 までの人生は、重大な選択が来るたびに止まって答えを待つ（ARCHITECTURE D5〜D7）。内容の拡張の後の実測（100人生、`answerKeyed`）で一周の重大な選択は平均10.87回（重い出来事4.71回、企画の話0.61回、そのほか5.55回）になり、仕様12.1の目安（3〜5回程度）を大きく超える。重い出来事の回数は利用者が遊んでから判断することになっている（CONTENT D2、D7）。仕様33.7は、止めずに見ていたい人のために、開始後に切り替える「重大選択もおまかせ」を仕様案として置き、対象の範囲を未決にしている（23.8）。

v0.3.0 の範囲（利用者、2026-11-25）は、性格・RP・印象（A。EXPRESSION.md）とこのおまかせ（B）で、2つの設計を並行して作った。A は「キャラの続け方を見直す」（EV65）を、転換期の重大な選択に畳んで付ける任意の欄にし（EXPRESSION D10。利用者の決定）、話題の広がり・誤解・修復の重い局面（EV14）を重大な選択 `expression.topic.heavy` にする。この設計は、それらをおまかせの範囲の決め方に入れる（D1）。

前提にした事実（仕様の写し `docs/spec/` と、release の head のコードで確認）:

- 33.7（仕様案）: 切替は開始後、初期値は OFF。ON の間、対象の選択では止まらず、基本気質・方針・生活余力・関係から選ぶ。決定は「おまかせで決定」として理由付きでログに残し、RUNNING・PAUSED で読める。対象外（常に停止）の仮案は、結婚・同居・子供（EV93）・関係の破局（EV95）等の私生活の大きな決定、退職・専業化、上京・転居、最終的な活動終了。公平性: プレイヤーが選ぶ場合より有利・不利な補正を入れない。R06（未回答を勝手に確定しない）の例外は、プレイヤーが明示的に ON にした場合だけ。37.8: EV93・EV95 は常に停止。
- 17.1 の論理データ OmakaseSetting / AutoDecisionRecord（ON／OFF と、おまかせで決めた選択と理由）。33.3 の初期値の表は「重大選択のおまかせ: OFF、いつでも」。人物は開始設定に `runSetup.omakase: false` と由来の項目 `v.omakase` を持ち、検査で false を守っている（PERSON の表、`src/person/validate.js`）。
- AT103（初期 OFF、ON でも対象外では停止、理由付きのログ）、AT104（同じシードで、おまかせの決定とプレイヤーが同じ選択肢を選んだ場合の結果が一致）、AT106（設定を生かした企画の効果係数が同種の企画と同じで、種族・一人称ごとの補正がない）。ARCHITECTURE D12 はこの3つを範囲外にしている。
- 回答の処理: 核の `choose` が、選択待ちの凍結した内容と `ctx.decision`（decisionId と optionId）で `apply` を呼び、結果の抽選は decisionId と optionId をキーにする（ARCHITECTURE D6、D8）。乱数は順番に依存しないキーで決まる。
- いまの重大な選択（登録している領域）: 活動 `activity.video_to_live`・`activity.format_review`、年代 `era.agency.offer`・`era.audition`・`era.independence`・`era.agency.dissolve`、夢 `dream.<種類>.offer`（live、song、anime、voice、game）、生活 `life.job.first`・`life.job.fulltime`・`life.money.shortfall`・`life.love.confess`・`life.love.future`・`life.home.move`・`life.rest.consider`・`life.rest.return`・`life.family.child_wish`・`life.rel.crisis`・`life.family.return`・`life.end.consider`・`life.heavy.comments`・`life.heavy.stalking`・`life.heavy.health`。
- 設定を生かした企画（EV70）は活動の `activity.motifProject`（`src/activity/occasions.js`）で、記録と、仲間がいれば仲間との親しさの加算（`occasions.motifGain` 3）だけを持つ。同じく仲間とのリレー企画（EV71、`activity.peer.relay`）の親しさの加算は `peers.relay.gain` 5。どちらも登録者・再生・同接・収支を変えない。調整値に種族・一人称の候補 id（`SP01`〜、`CS01_01`〜）を使う値はない。

## 決定

### D1: おまかせの対象は、活動の選択と、仕事・休みの回りの選択にし、私生活の大きな決定、暮らしの場所、仕事を辞めること、名義が替わり得ること、活動の終わり、重い出来事は止まる

| 項目 | 内容 |
|---|---|
| 決めたこと | 下の表の「おまかせ」の選択だけを、おまかせが入っている間に止まらずに決める。「止まる」の選択は、おまかせを入れていても止まって答えを待つ。対象の選択でも、活動を終える選択肢（`life.rest.return` の `end`）と、活動の区切りに進む選択肢（`life.family.return` の `consider_end`）は、おまかせでは選ばない（重みを0にする。プレイヤーはこれまでどおり選べる）。新しく足す重大な選択は、登録する領域がその設計で、どちらに入れるかと理由を書く。 |
| 理由 | 33.7 の仮案（私生活の大きな決定、退職・専業化、上京・転居、最終的な活動終了）と 37.8（EV93・EV95）を止まる側に置き、そのほかで一周に多く来る選択（配信を始めるか1.27回、形式の見直し0.98回、休止明け0.67回、企画の話0.61回）を対象にすると、入力の数が最も減る。交際を始めるか（告白）は相手の気持ちを含む私生活の決定（10.3）なので、仮案の「等」に入れて止める。オーディションの合格・独立・解散の後は名義が替わり、観察している名義の活動が終わる（ERA D8）ので、最終的な活動終了に準じて止める。重い出来事は、対処を毎回選ぶ形を利用者が選んでいる（CONTENT D7）。 |
| 検討した他の案 | VTuberとしての活動の選択だけを対象にする案: 生活の選択（最初の仕事、資金不足、休養、休止明け）で毎回止まり、減る回数が少ない（下の見込み）。仕様の仮案どおり広くする案（告白、オーディション、独立、解散の後も対象）: 名義の交代が観察者の知らないうちに起こる。重い出来事も、おまかせが入っている間は対処を決めて止めない案: 一周の止まる回数はさらに約4.7回減るが、利用者は前の決定（対処を毎回選ぶ）をおまかせでも保つ形を選んだ。 |
| 決めた人・日付 | Claude（vtl3-omakase）、2026-11-25。仕様10.3、12.9、15.1、33.7、37.8、CONTENT D7、ERA D8 に基づく。範囲（推奨の「活動と仕事・休みまで」）と、重い出来事をおまかせでも毎回止めることは利用者（2026-11-25）。 |

| 選択 | 一周の数（実測） | おまかせ／止まる | 理由 |
|---|---|---|---|
| `activity.video_to_live`（配信を始めるか） | 1.27 | おまかせ | 活動の形式の選択。気質と方針、準備の費用で決められる |
| `activity.format_review`（形式の見直し） | 0.98 | おまかせ | 同上。疲れも分かっていることに出ている |
| `era.agency.offer`（事務所からの声） | 0.21 | おまかせ | 名義はそのままで、契約の条件が分かっている |
| `dream.<種類>.offer`（企画の話） | 0.61 | おまかせ | 費用・時間・日付が分かっていて、払えない規模は選択肢にない（DREAM D8） |
| A の「キャラの続け方を見直す」（EV65。転換期の選択に畳んだ任意の欄） | 転換期の選択に付く | 付いた選択に従う | 単独の選択ではないので止まる回数を足さない。おまかせが付いた選択を決めたときは、公開表現の領域が次の月初にその領域の規則で見直しを決める（EXPRESSION D10。下の D6 の注） |
| `life.job.first`（最初の仕事） | 0.18 | おまかせ | 仕事を辞める選択ではなく、学業の終わりの仕事の選び方 |
| `life.money.shortfall`（資金不足） | 0.20 | おまかせ | 生活余力の選択（33.7「生活余力」） |
| `life.rest.consider`（休養） | 0.31 | おまかせ | 休み方の選択。休む・減らす・続けるのどれも戻せる |
| `life.rest.return`（休止明け） | 0.67 | おまかせ（`end` は選ばない） | 戻り方の選択。活動を終えるのは止まる側の決定 |
| `life.family.return`（育児休業からの復帰。EV96） | 0.10 | おまかせ（`consider_end` は選ばない） | 37.8 が止まる側に置くのは EV93・EV95。EV96 は戻り方の選択 |
| `life.love.confess`（告白） | 0.28 | 止まる | 相手の気持ちを含む私生活の決定 |
| `life.love.future`（結婚・同居） | 0.19 | 止まる | 33.7 |
| `life.family.child_wish`（EV93） | 0.22 | 止まる | 33.7、37.8 |
| `life.rel.crisis`（EV95） | ― | 止まる | 33.7、37.8 |
| `life.job.fulltime`（専業化・退職） | 0.01 | 止まる | 33.7 |
| `life.home.move`（上京） | 0.36 | 止まる | 33.7 |
| `era.audition`、`era.independence`、`era.agency.dissolve` | 0.21、0.09、0.15 | 止まる | 名義が替わり得る（ERA D8） |
| `life.end.consider`（活動の区切り。転生を含む） | 0.22 | 止まる | 33.7 の最終的な活動終了 |
| `life.heavy.comments`、`life.heavy.stalking`、`life.heavy.health` | 4.71（3つの合計） | 止まる | CONTENT D7（対処を毎回選ぶ）。利用者がおまかせでも保つ形を選んだ |
| `expression.topic.heavy`（A の EV14。話題の広がり・誤解・修復の重い局面） | A の設計 | 止まる | 重い出来事と同じ扱い（支援の案内を添えて毎回選ぶ） |

- 一周の数は ARCHITECTURE D12 の実測（100人生、`answerKeyed`。休止明けと重い出来事は内容の拡張の後、ほかはその前の値）。
- 止まる回数の見込み（実測の数からの足し算。おまかせの選び方で人生の道筋が変わるので、実際の値は D9 の測定で出す）: おまかせを切ったとき一周約10.9回、入れたとき約6.3回（うち重い出来事約4.7回）。

### D2: おまかせは初めは切ってあり、観察の画面の上部の操作「重大な選択もおまかせ」で、いつでも入れたり切ったりできる。核の操作 `core.omakase` で変え、入れる前に来ていた選択は決めない

| 項目 | 内容 |
|---|---|
| 決めたこと | 人生の状態に `state.omakase = { on, since }`（`since` は入れた日。切ってあれば null）を持つ。始めたときは `on: false`（どの開始の入口でも。別年代の人生も切ってある）。開始設定の `runSetup.omakase` は初期値 OFF の由来の記録で、今までどおり false のまま（人物の検査が守る）。入り切りは核が持つ利用者の操作 `core.omakase`（`game.act('core.omakase', { on: true|false })`。RUNNING と CHOICE の間）で行い、操作の列に残る（ARCHITECTURE D9 の `act`）。今と同じ値なら `NO_CHANGE`、引数が `{ on: 真偽 }` でなければ `BAD_ARGS` で、状態を変える前に拒む（ゲームは止めない）。入れたとき、すでに来ている選択待ちはおまかせで決めず、プレイヤーが答える（入れた後に来た選択から決める）。画面は観察の画面の上部の操作（停止／再開・速度の並び）に切替えを置き、停止の理由を変えない（入れても切っても、止まっているものは止まったまま、進んでいるものは進んだまま）。 |
| 理由 | 33.7（初期 OFF、開始後に切り替える）、33.3（いつでも）、AT103。仕様の「一時停止メニュー」はこの画面にないので、停止／再開と同じ上部の操作に置き、止めずに切り替えられるようにする（いつでも）。操作の列に残せば、やり直しと保存・読込みの後も同じになる（D7）。来ている選択待ちを決めないのは R06 の例外を「明示的に入れた後」に限るため（33.7）。 |
| 検討した他の案 | 表示の設定（UI D13）に置く案: 表示の設定は画面の好みでブラウザに残り、人生の計算に入らない。おまかせは人生の進み方を変えるので、その人生の状態と操作の列に置く。開始前の設定の画面にも置く案: 33.7 は開始後の切替えで、開始前に入れたい人も上部の操作で最初の選択の前に入れられる。来ている選択待ちもすぐ決める案: 選択を読んでいる途中で入れると、読んでいたものが勝手に決まる。 |
| 決めた人・日付 | Claude（vtl3-omakase）、2026-11-25。仕様2.3、33.3、33.7、AT103、ARCHITECTURE D7、D9 に基づく。 |

### D3: おまかせの決め方は、選択を登録した領域が選択肢ごとの重みと理由を返し、核が決めた乱数のキー（decisionId）で1つを引く。領域は選択待ちに示した事実と本人の気質・方針・見えている暮らしの値だけを使う

| 項目 | 内容 |
|---|---|
| 決めたこと | 重大な選択の定義に任意の欄 `omakase: { pick(ctx, instance) }` を足す（D1 の「おまかせ」の選択だけが持つ。持たない選択は止まる）。`pick` は選択肢ごとに `{ options: [{ id, weight, because }] }` を返す（`weight` は0以上の有限の数、`because` は理由の文の行 `{ textKey, args }` の並び）。核は重みの合計が0なら止める（選択待ちにする）。0より大きければ、世界のシードとキー `core|omakase|<decisionId>` の一様乱数 u で、選択待ちの選択肢の並びの順に重みを足し、u×合計を最初に超えた選択肢を選ぶ。`pick` に渡す `ctx` は読むだけの窓（段階 `omakase`）で、`ctx.rng`、予定、記録、台帳の記入、器の変更、`ctx.end` は使えず（呼べば例外でゲームが止まる）、読める欄は選択の `eligible` と同じ（状態、調整値、名義・チャンネルの読取り、`ctx.ledger.cash()`・`available()`、`ctx.world.at`）。核は `ctx.omakase` に、人物の基本気質（`setup.person.coreDisposition` の8軸の写し）、活動との距離感（`setup.runSetup.policy.distance`）、重みと理由を作る関数 `score(rule)` を置く（下）。`instance` は選択待ちの凍結した写し（`apply` が受け取るものと同じ）。 |
| 理由 | 33.7 の「基本気質・方針・生活余力・関係から選ぶ」を、選択肢の意味を知っている領域が決め、引き方と記録を核の一か所に置ける（ARCHITECTURE D1、D6 の分け方と同じ）。キーの決まった乱数なので、ほかの領域の抽選をずらさない（D8）。重みで引くので、同じ気質の人がいつも同じ道を通るのではなく傾向として出る。読むだけの窓と、示した事実だけを使う決まりで、プレイヤーが見られない先の結果（`apply` の抽選、企画の延期・中止の抽選など）を見て選ぶことがない（7.4、33.7 の公平性）。 |
| 検討した他の案 | 核がすべての選択の規則を表で持つ案: 核が各領域の状態と選択肢の意味を読むことになり、D1 の持ち主の分け方が崩れる。いちばん重い選択肢を必ず選ぶ案: 気質の値の小さな差で同じ選択に偏り、人生の幅がなくなる。`pick` に `ctx.rng` を渡して領域が引く案: 引き方と記録が領域ごとに分かれ、AT104 の確かめ方も分かれる。 |
| 決めた人・日付 | Claude（vtl3-omakase）、2026-11-25。仕様7.4、18.1、33.7、ARCHITECTURE D1、D6、D8、PERSON の表（気質は選択の傾向に使ってよい）に基づく。 |

`ctx.omakase.score(rule)`（核）:

- `rule = { base, lean, distance }`。`base` は0より大きい数、`lean` は気質の軸の名前から強さ s（−0.6〜0.6。`omakase.leanMax`）への表、`distance` は距離感（`hobby`、`balanced`、`career`）から0より大きい倍率への表（省いた距離感は1）。範囲の外なら例外（ゲームが止まる。領域の試験で調整値を確かめる）。
- 重み = `base` × Π（1 + s ×（2d − 1））× `distance[今の距離感]`。d は気質の軸の値（0〜1）。1つの軸の倍率は0.4〜1.6に収まる。
- 理由の行: 軸ごとの寄与 s ×（2d − 1）が `omakase.reasonMin`（0.15）以上のものを大きい順に `omakase.reasonAxes`（2）つまで、`{ textKey: 'core.omakase.axis', args: { axis, side } }`（`side` は d が0.5以上なら `high`、未満なら `low`）。距離感の倍率が `omakase.distanceReason`（1.2）以上なら `{ textKey: 'core.omakase.distance', args: { distance } }` を足す。
- 返り値 `{ weight, because }`。領域は、選択肢を出せない条件（費用が払えないなど）で `weight` を0にし、領域の理由の行（例「疲れがたまっている」）を `because` の先頭に足してよい。1つの選択肢の `because` は `omakase.becauseMax`（3）行まで（多ければ核が先頭から切る）。理由の行がなければ核が `core.omakase.plain`（「気質と方針からは決め手がなく、成り行きで選んだ」）を入れる。

理由の文（核の文。決めつけず、よい・悪いを言わない）:

| 軸 | `high` | `low` |
|---|---|---|
| `sociability` | 人と関わるのが好き | ひとりで進めるのが好き |
| `caution` | 慎重なほう | 思い切りがいい |
| `planning` | 計画を立てて進めたい | その場で決めるほう |
| `expressiveness` | 表に出して伝えたい | 控えめに伝えるほう |
| `competitiveness` | 上を目指したい | 自分のペースを大事にしたい |
| `curiosity` | 新しいことを試したい | 慣れたやり方が好き |
| `careOrientation` | まわりの人を大事にしたい | 自分の時間を大事にしたい |
| `feedbackSensitivity` | 反応を気にしやすい | 反応をあまり気にしない |

距離感: `hobby` 「活動は趣味の距離感」、`balanced` 「本業と両立する方針」、`career` 「将来は専業を目指す方針」。

### D4: 選択ごとの重みの規則は、その選択を登録した領域の調整値に `omakase.<選択>` として置き、下の表を初期値にする（すべて仮置き）

| 項目 | 内容 |
|---|---|
| 決めたこと | 下の表の値を、各領域の `params/<領域>.json` の `omakase.<選択の名前>`（選択肢の id から D3 の `rule` への表）に置く。由来は「OMAKASE D4」、区分は「仮置き」、`provisional: true`。領域の `pick` は表の `rule` で `ctx.omakase.score` を呼び、表の「条件と領域の理由」を足す。公開表現の領域の畳んだ見直しの規則（`omakase.styleReview`。EXPRESSION D10）も同じ形で、その領域の設計が値を決める。 |
| 理由 | 33.7 の4つの材料（気質、方針、生活余力、関係）を、選択肢ごとの傾向として調整値で直せる形にする（ARCHITECTURE D11）。強さは軸ごとに0.6以下で、どの気質の人にもどの選択肢も起こり得る（AT140 が求める「すべて選べる」と同じ考え。おまかせが1つの選択肢に決め打ちしない）。 |
| 検討した他の案 | 選択ごとに式をコードに書く案: 調整のたびにコードの変更が要り、由来を値ごとに書けない（D11）。 |
| 決めた人・日付 | Claude（vtl3-omakase）、2026-11-25。仕様4.1、9.3、9.4、10.4、33.7、P-18a（気質の軸）に基づく。値は遊んだ後の調整で直す。 |

表の書き方: `base`、`lean`（軸 強さ）、`distance`（趣味／両立／専業志向。書いていなければ1／1／1）。

活動（`params/activity.json`）:

| 選択 | 選択肢 | base | lean | distance | 条件と領域の理由 |
|---|---|---|---|---|---|
| `videoToLive` | `trial`（一度試す） | 1.0 | curiosity +0.5、caution −0.3 | 0.8／1／1.2 | |
| | `regular`（定期の配信を準備する） | 0.5 | competitiveness +0.4、sociability +0.4、caution −0.3 | 0.4／1／1.6 | 準備の費用が払えない（`args.affordable` が false）なら0 |
| | `keep`（配信せずに続ける） | 1.2 | caution +0.4、sociability −0.3、feedbackSensitivity +0.3 | 1.4／1／0.7 | `regular` を0にしたら理由「準備の費用が今の資金を超える」 |
| `formatReview` | `keep` | 1.5 | caution +0.3、planning +0.2 | | |
| | `to_<形式>`（形式を変える） | 0.5 | curiosity +0.5、expressiveness +0.3、caution −0.3 | | |
| | `stop_live`（配信をやめる） | 0.5 | sociability −0.4、feedbackSensitivity +0.4 | 1.3／1／0.8 | |
| | `to_stream`（配信中心にする） | 0.5 | sociability +0.5、competitiveness +0.2 | 0.8／1／1.3 | |
| | `pace_calm`（ペースを落とす） | 1.5 | caution +0.3、careOrientation +0.2 | 1.2／1／0.8 | 理由「疲れがたまっている」（疲れが高いときだけ出る選択肢） |
| | `pace_normal`（元のペースに戻す） | 1.0 | competitiveness +0.3 | 0.8／1／1.3 | 理由「疲れが抜けている」 |

年代（`params/era.json`）:

| 選択 | 選択肢 | base | lean | distance | 条件と領域の理由 |
|---|---|---|---|---|---|
| `agencyOffer` | `join`（所属する） | 1.0 | competitiveness +0.3、sociability +0.3、caution −0.2 | 0.5／1／1.8 | |
| | `keep`（今のまま続ける） | 1.0 | caution +0.3、sociability −0.2 | 1.5／1／0.6 | |

夢（`params/dream.json`。5つの種類で共通）:

| 選択 | 選択肢 | base | lean | distance | 条件と領域の理由 |
|---|---|---|---|---|---|
| `offer` | `accept`（受ける） | 1.0 | curiosity +0.3、expressiveness +0.3、competitiveness +0.2、caution −0.2 | 0.6／1／1.5 | 今の夢がこの企画の種類に当たる（`offers.dreamKinds` の対応）なら×1.5、理由「夢に近い話」 |
| | `smaller`・`cheaper`（規模・費用を抑えて受ける） | 0.8 | caution +0.4、planning +0.2 | | 夢は同上 |
| | `decline`（断る） | 0.8 | caution +0.4 | 1.5／1／0.6 | |

- 払えない規模は選択肢に出ない（`build` が今の資金で選ぶ。DREAM D8）ので、夢の `pick` は費用を見直さない。夢に近い話を受けやすくするのは選び方の傾向で、企画の結果の計算は変えない（12.7、DREAM の「夢は登録者・能力・お金の計算を変えない」はそのまま）。

生活（`params/life.json`）:

| 選択 | 選択肢 | base | lean | distance | 条件と領域の理由 |
|---|---|---|---|---|---|
| `jobFirst` | `salary`（会社に勤める） | 1.0 | caution +0.4、planning +0.3 | 1.2／1／0.7 | |
| | `shift`（シフト制の仕事） | 0.8 | curiosity +0.2、planning −0.2 | | |
| | `parttime`（アルバイトを続けて活動に時間を使う） | 0.6 | competitiveness +0.3、expressiveness +0.3、caution −0.4 | 0.5／1／1.8 | |
| `moneyShortfall` | `extra_work`（アルバイトを増やす） | 1.2 | planning +0.3、caution +0.3 | 1／1／1.2 | 理由「生活費が足りない月が続いた」（全選択肢） |
| | `less_activity`（活動の時間を減らす） | 1.0 | careOrientation +0.2 | 1.4／1／0.6 | |
| | `continue`（このまま続ける） | 0.4 | caution −0.4、competitiveness +0.3 | 0.8／1／1.5 | |
| `restConsider` | `rest`（しばらく休む） | 1.0 | caution +0.3、feedbackSensitivity +0.3 | 1.2／1／0.9 | 直近8週の活動が長い（出る確率を2倍にする条件）なら理由「活動の時間が長い週が続いている」 |
| | `reduce`（予定を減らして続ける） | 1.2 | planning +0.3 | | |
| | `continue`（このまま続ける） | 0.8 | competitiveness +0.4、caution −0.3 | 0.8／1／1.3 | |
| `restReturn` | `back`（元のペースで戻る） | 1.0 | competitiveness +0.3 | 0.9／1／1.3 | |
| | `back_slow`（ペースを落として戻る） | 1.0 | caution +0.3、careOrientation +0.2 | 1.2／1／0.9 | |
| | `extend`（休止を延ばす） | 0.4 | caution +0.3、feedbackSensitivity +0.3 | 1.2／1／0.8 | |
| | `end`（活動を終える） | 0 | | | おまかせでは選ばない（D1） |
| `familyReturn` | `back`（元の頻度で戻る） | 1.0 | competitiveness +0.3 | 0.9／1／1.3 | |
| | `back_changed`（頻度・時間帯を変えて戻る） | 1.2 | careOrientation +0.4、planning +0.2 | 1.2／1／0.9 | |
| | `extend`（休止を延ばす） | 0.5 | careOrientation +0.3 | 1.2／1／0.8 | |
| | `consider_end`（卒業を考える） | 0 | | | おまかせでは選ばない（D1） |

- `base` が0の選択肢は調整値に `{ "base": 0 }` と書き、`score` を呼ばずに重み0にする（`score` は0より大きい `base` だけを受け付ける）。

### D5: おまかせの決定は、プレイヤーが同じ選択肢を選んだときと同じ処理で適用し、結果・記録・止まり方の数え方を変えない

| 項目 | 内容 |
|---|---|
| 決めたこと | 境界の進行（ARCHITECTURE D5 の手順3）で、核は選択待ちを今までどおり作る（前提の再検査、月の上限の数え方、延期・取消し、decisionId、`build`、選択待ちの内容）。おまかせが入っていて、その選択の定義が `omakase` を持ち、選択待ちがおまかせを入れた後に来たものなら、すぐに `pick` と引きで選択肢を決め、`choose` と同じ内部の回答の処理（`apply`、出来事の記録、`state.decisions`、終わりの処理）で適用する。その `advance()` は、選択待ちを出したときと同じくそこで返る（`stepCount` を1増やし、`saveHint: true`、状態は RUNNING）。違うのは、操作の列 `opLog` に回答を残さないこと（利用者の操作ではない。D7）と、記録の「決めた人」と理由（D6）だけ。重みの合計が0なら、今までどおり選択待ちにして止まる。おまかせの決定も月の重大な選択の上限（`choices.maxMajorPerMonth`）に数える。 |
| 理由 | 33.7 の公平性と AT104。回答の処理を1つにすれば、おまかせ専用の補正が入る場所がない。選択を出した `advance()` で返れば、プレイヤーが答えたときと境界の数・`stepCount`・その後の操作の step が同じになり、状態が「決めた人」と理由のほかは一致する。月の上限を同じに数えないと、次の選択が出る日が変わり、結果が一致しない。 |
| 検討した他の案 | おまかせの決定を選択待ちを作らずに `apply` だけ呼ぶ案: 月の上限、decisionId、選択の記録が別の道になり、一致を保ちにくい。おまかせの決定を月の上限に数えない案（止まらないので間隔を空ける必要がない）: 同じ選択肢を選んだプレイヤーと次の選択の日がずれ、AT104 を満たさない。 |
| 決めた人・日付 | Claude（vtl3-omakase）、2026-11-25。仕様7.3、33.7、AT104、ARCHITECTURE D5、D6 に基づく。 |

### D6: おまかせの決定は、選択の出来事の記録に「おまかせで決定」と理由の行を持たせ、観察の画面の出来事の一覧でいつでも読める

| 項目 | 内容 |
|---|---|
| 決めたこと | AutoDecisionRecord は、選択の出来事の記録（EventRecord）の「選択と回答」の部分に置く: `choice = { decisionId, choiceId, optionId, textKey, args, by, because }`。`by` は `player` か `omakase`、`because` はおまかせのとき選んだ選択肢の理由の行（D3。1〜3行）、プレイヤーのとき空。`state.decisions` の回答の行にも `by` と、回答した時点の `step`（`stepCount`）を足す。重みの合計が0で止めた選択待ちには印 `undecided: true` を付ける。核の読取り `events` の行に `decidedBy`（`player`・`omakase`。選択の記録でなければ null）と `because`（理由の文の並び。核の文は核が、領域の文は選択を登録した領域の `text` が作る）を足す。読取り `omakase` は `{ on, since（YYYY-MM-DD か null）, decided（おまかせで決めた数） }`。読取り `pending` に `omakaseNote`（おまかせが入っているのに止まった理由の文。対象外「この選択は、おまかせでも自分で決めます」、入れる前に来た選択「おまかせを入れる前に来た選択です」、決めきれない「おまかせでは決めきれない選択です」。おまかせが切ってあれば null。定義が `omakase` を持たなければ対象外、選択待ちに `undecided` があれば決めきれない、それ以外は入れる前に来た選択）を足す。画面（UI）は、出来事の一覧の選択の行に「おまかせで決定」の印と「（おまかせで選んだこと: …）」「理由: …・…」を出し、読み上げ用の領域に「おまかせで決めました: <選択の題>」を知らせる。選択の対話には `omakaseNote` を出す。観察は止めない。 |
| 理由 | 33.7（「おまかせで決定」として理由付きでログに残し、RUNNING・PAUSED で読める）、AT103、17.1。選択の記録はすでに選んだ選択肢と文を持ち、二つの生活の一覧に出る（UI D7）ので、同じ記録に「決めた人」と理由を足せば、別の一覧と画面を作らずに読める。対話の注記で、止まった選択が対象外だと分かる（AT103「ONでも対象外の選択では停止」）。 |
| 検討した他の案 | AutoDecisionRecord を別の一覧に持つ案: 選択の記録と二重になり、食い違いの検査が要る。おまかせの決定のたびに数秒の帯で知らせる案: 一周に4〜5回来る決定のたびに表示が動き、観察を邪魔する。一覧の印と読み上げで足りる。結果の振り返りに節を足す案: 仕様が求めていない。後の版の候補（未決事項）。 |
| 決めた人・日付 | Claude（vtl3-omakase）、2026-11-25。仕様5.4、17.1、33.7、AT103、ARCHITECTURE D6、UI D7、D8 に基づく。 |

- 夢の見直しの欄（DREAM D5。転換期の選択に畳んで付く）は選択の対話にあるので、おまかせで決めた選択には出ない。夢はそのまま残り、夢の画面からいつでも見直せる。
- 「キャラの続け方を見直す」の欄（EXPRESSION D10。転換期の選択に畳んで付く）も対話に出ない。おまかせが付いた選択を決めたとき（回答の `by` が `omakase`）は、公開表現の領域が次の月初にその回答を読み、自分の規則で見直しを決める: 見直しを勧めていなければ今の見せ方のまま、演じることの負担に気づいた後（EV89）で勧めているときは、続ける・少し素を混ぜる・自然な見せ方へのどれかを D3 と同じ式（核が書き出す `score`）で重みを付けて引く。新しい見せ方（主と副の選び直し）はおまかせでは選ばない。

### D7: 入り切りは操作の列に残し、おまかせの決定は状態から作り直す。保存は形の版を上げ、おまかせの状態と記録を検査する

| 項目 | 内容 |
|---|---|
| 決めたこと | 操作の列には、入り切りの操作 `{ op: 'act', id: 'core.omakase', args: { on }, date, step }` だけが残り、おまかせの決定は残らない。やり直し（`replayOps`）は今までどおり操作の列を step の順に再生し、おまかせの決定は同じ状態から同じキーで作り直される。保存は `state.omakase` を含み、読み込んだ後もおまかせが入ったまま続く。保存の形の版 `saveFormat` を3に上げる（記録と状態の形が変わる。古い保存は読まない。ARCHITECTURE D10）。検査に足す: `state.omakase` の形（`on` は真偽、`since` は入っていれば観察の範囲の日、切ってあれば null）、`by` が `player`・`omakase` のどちらか、`omakase` の回答には `because` が1〜3行あり、その回答の `step` の時点でおまかせが入っていた（操作の列の入り切りのうち、step がその回答の step 以下の最後のものが「入」）こと、選択待ちの `undecided` は真偽で、おまかせが入っていた選択待ちだけが持つこと、`player` の回答は操作の列に同じ decisionId の回答があること、`because` の textKey が `core.` か選択の領域の接頭辞で始まること。 |
| 理由 | 決定を操作の列に入れると、やり直しで同じ決定が2度答えられる（選択待ちがないのに回答する）。入り切りだけを残せば、AT14 の再現（同じ seed と同じ操作の列から同じ結果）がおまかせの人生でも成り立つ。古い保存を移行しないのは利用者の決まり（2026-11-15）。 |
| 検討した他の案 | おまかせの決定も操作の列に `by: 'omakase'` で入れ、やり直しで飛ばす案: 飛ばす規則がやり直しと検査の両方に要り、片方の誤りで食い違う。入り切りを操作の列でなく状態だけに持つ案: やり直しで入れた日が分からない。 |
| 決めた人・日付 | Claude（vtl3-omakase）、2026-11-25。仕様7.3、17.2〜17.4、18.1、AT14、ARCHITECTURE D8、D10、利用者の決まり（2026-11-15）に基づく。 |

### D8: 設定を生かした企画（EV70）は、仲間との親しさの増え方をリレー企画と同じ値にし、種族・一人称の候補ごとの値を持たないことを試験で確かめる

| 項目 | 内容 |
|---|---|
| 決めたこと | `activity.motifProject`（EV70）の「仲間とのリレーとして親しさを足す」に、リレー企画（EV71）と同じ `peers.relay.gain` を使い、`occasions.motifGain` を除く。AT106 として、(1) 活動・生活・夢・年代の調整値に種族（`SP<番号>`）・一人称（`CS01_<番号>`）の候補 id がない、(2) EV70 は公開物・配信・台帳・技術を変えず、親しさの加算はリレー企画の値と同じ、(3) 同じ seed で種族と一人称（自由入力を含む）だけを変えた2つの人生で、EV70・EV74・EV92 の記録の日と相手と親しさの変化が同じ、を確かめる（数値の一致は AT105 の試験が確かめている）。 |
| 理由 | AT106 と 34.4（EV70 は通常の企画として既存のモデルで計算し、係数は同じ種類の他の企画と共通）。EV70 は「同じ系統の仲間とのリレー」（CONTENT D4）なので、同じ種類はリレー企画で、親しさの増え方が違う理由がない。人気の計算に係数を持たないことは、記録だけの作り（CONTENT D4、ACTIVITY D20）で満たしている。 |
| 検討した他の案 | 今の値（3）のまま、人気の係数がないことだけを確かめる案: 受入条件「同じ種類の企画と同じ」をリレー企画と比べたときに満たさない。 |
| 決めた人・日付 | Claude（vtl3-omakase）、2026-11-25。仕様34.4、AT106、CONTENT D4、ACTIVITY D20 に基づく。CONTENT D4 の親しさの値（＋3）をこの決定で変える。 |

### D9: 一周で止まる回数を、おまかせを切った人生と、最初から入れた人生で、同じ seed の並びで測って報告する

| 項目 | 内容 |
|---|---|
| 決めたこと | 一括の測定（`test/integration/batch.js`、`VTL_BATCH=1` のときだけ）に、おまかせの測定を足す。同じ seed の並び（既定100）と回答の決まり（`answerKeyed`。止まった選択だけに使う）で、(a) おまかせを切った人生、(b) 開始の直後（最初の `advance()` の前）におまかせを入れた人生を動かし、一周で止まった回数（平均・10%点・中央・90%点）、選択の id ごとの止まった数とおまかせで決めた数（1人生あたり）、重い出来事の分を分けて出す。統合の作業が release の head で測り、報告に書く。 |
| 理由 | goal の受入条件4。D1 の見込みは実測の足し算で、おまかせが選ぶ道（配信を始める・断るなど）で後の選択の数が変わるので、実際に動かして測る。 |
| 検討した他の案 | 見込みだけを報告する案: 受入条件が測定を求めている。 |
| 決めた人・日付 | Claude（vtl3-omakase）、2026-11-25。goal の受入条件、ARCHITECTURE D12 の一括の測定に基づく。 |

### D10: 試験は、核の仕組みを仮の領域で、規則を各領域で、実際の領域をつないだ一致・やり直し・保存を統合で確かめ、AT103・AT104・AT106 を割り当てる

| 項目 | 内容 |
|---|---|
| 決めたこと | 下の表のとおり。名前は ARCHITECTURE D12 の決まり（`ATnn: …`、一部なら `ATnn（一部）: …`）。 |
| 理由 | ARCHITECTURE D12 の受け持ちの分け方。AT104 は実際の領域の `apply` を通して確かめる必要がある（仮の領域だけでは各領域の結果の抽選が入らない）。 |
| 検討した他の案 | 統合の試験だけで確かめる案: 核の仕組みの誤りが、全部の領域がそろうまで見つからない。 |
| 決めた人・日付 | Claude（vtl3-omakase）、2026-11-25。ARCHITECTURE D12 に基づく。 |

| 持ち主 | AT と確かめること |
|---|---|
| 核 | AT103（一部: 初めは切ってある、`core.omakase` の拒否、対象の選択は止まらず対象外と入れる前の選択待ちと重み0は止まる、記録の `by` と理由）、AT104（一部: 仮の領域で、おまかせの人生と同じ選択肢を答えた人生が「決めた人」と理由と操作の列を除いて一致）、`pick` の窓で書込みと乱数が使えない、引きのキーがほかの領域の値を変えない、AT14（一部: 入り切りを含む操作の列からのやり直し、おまかせが入ったままの保存と読込みの後の続き） |
| 活動 | AT106（一部: 調整値の候補 id、EV70 の効果とリレー企画の値）、規則の試験（各選択肢が選ばれ得る、費用が払えない `regular` を選ばない、理由の行） |
| 年代・夢・生活 | 規則の試験（各選択肢が選ばれ得る、重み0の選択肢を選ばない、理由の行、調整値の範囲） |
| 画面 | AT103（一部: 切替えの初めの表示が「切」、入り切りが停止を変えない、出来事の一覧の印と理由、対話の注記） |
| 核（統合） | AT103（実際の領域で、おまかせを入れた人生で止まったのは D1 の「止まる」と入れる前・重み0のものだけで、決めたものは「おまかせ」の選択だけ）、AT104（実際の領域の複数の seed で一致。公開表現があれば畳んだ見直しも写す）、AT106（一部: 種族と一人称だけを変えた2つの人生の EV70・EV74・EV92 の記録）、AT14（一部: おまかせの人生の再現と保存・読込み）、D9 の測定 |

## 全体構成（ARCHITECTURE.md）の変更

核の作業（作業1）が ARCHITECTURE.md を直す。

1. D2 の差込口の表: `choice` に任意の欄 `omakase: { pick(ctx, instance) }`（D3）。処理に渡す `ctx` の段落に、`pick` の読むだけの窓（段階 `omakase`）と `ctx.omakase`（`disposition`、`distance`、`score`）を足す。
2. D3: 状態の表に `omakase`（`{ on, since }`）。`decisions` の回答の行に `by` と `step`、出来事の記録の「選択と回答」に `by` と `because`、選択待ちに `undecided`。核が読む人物の欄に `person.coreDisposition` と `runSetup.policy.distance`（おまかせの決め方だけ）。
3. D5 の手順3: おまかせの対象の選択待ちは、すぐに決めて適用し、そこで返る（D5）。
4. D6: おまかせの決定の仕組み（D3、D5、D6）、月の上限に数えること、操作の列に残さないこと。`src/core/omakase.js` の `score(rule, { disposition, distance, params })` は、領域が import してよい純粋な関数として書き出す（公開表現の畳んだ見直しの重みに使う。EXPRESSION D10）。
5. D7: おまかせの決定は停止の理由を立てない（選択待ちの理由が立たない）。
6. D8: 乱数のキー `core|omakase|<decisionId>`（世界のシード）。
7. D9: 操作の表に `game.act('core.omakase', { on })`（核が持つ利用者の操作。拒否 `NO_CHANGE`、引数が `{ on: 真偽 }` でなければ `BAD_ARGS`）。核の読取りの表に `omakase`、`events` の `decidedBy`・`because`、`pending` の `omakaseNote`。「RP・公開表現・印象・おまかせは範囲外」の文からおまかせを除く。
8. D10: 今の版を `saveFormat` 3 にし、検査の段落に D7 の検査を足す。
9. D11: 核の調整値の表に `omakase.leanMax`（0.6）、`omakase.reasonMin`（0.15）、`omakase.reasonAxes`（2）、`omakase.distanceReason`（1.2）、`omakase.becauseMax`（3）（由来 OMAKASE D3・ゲーム設定・暫定）。
10. D12: v0.3.0 の AT の割り当ての表（D10 の表）と、範囲外の行から AT103・AT104・AT106 を除く（AT102 は範囲外のまま）。統合の作業が一括の測定の結果（D9）を足す。

A（性格・RP・印象）も ARCHITECTURE.md と核のファイル（保存の形の版を含む）を変える見込みなので、どちらの作業を先にするかは統括が決める。保存の形の版は v0.3.0 で1度だけ上げる（先に入った作業が3にし、後の作業は3のまま形の検査を足す）。

## 他の領域の設計の変更と、変える既存のファイル

所有のまとまりごとに書く。各領域の設計文書はその実装の作業で直す。

核（作業1）:

- 新規: `src/core/omakase.js`（`pickCtx`、`score`、`drawOption`、理由の行の組立て、`core.omakase` の操作）、`test/core/omakase.test.js`。
- 変える既存のファイル: `src/core/engine.js`（選択待ちの後のおまかせの決定、`choose` と共通の回答の処理、`core.omakase` の登録）、`src/core/registry.js`（`choice` の `omakase` の欄の検査、核の操作の id `core.` の予約）、`src/core/state.js`（`state.omakase` の初期値）、`src/core/events.js`（選択の記録の `by`・`because`）、`src/core/save.js`（検査）、`src/core/views.js`（`omakase`、`events`、`pending`、核の文 `core.omakase.*`）、`src/core/version.js`（`saveFormat` 3、核の版）、`params/core.json`、`test/helpers/game.js`（回答の決まり `answerLike(記録)`、比べるための写し `withoutDecider(state)`）、`test/helpers/stubAreas.js`（おまかせの規則を持つ仮の選択）、`docs/design/ARCHITECTURE.md`（上の節）、`docs/design/PERSON.md`（「他の領域に渡すもの」の `coreDisposition` と `policy` の読む領域に核を足す1行。人物のコードは変えない。統括の承認が要る小さな編集）。

活動（作業2。ACTIVITY.md の重大選択の節と D20 の EV70 の行、CONTENT.md の D4 の EV70 の行を直す）:

- 新規: `test/activity/omakase.test.js`。
- 変える既存のファイル: `src/activity/choices.js`（2つの選択の `omakase.pick`）、`src/activity/occasions.js`（EV70 の親しさを `peers.relay.gain` に）、`src/activity/text.js`（理由の文 `activity.omakase.*`）、`params/activity.json`（`omakase.videoToLive`、`omakase.formatReview`、`occasions.motifGain` を除く）、`src/activity/index.js`（版）、`test/activity/occasions.test.js`（EV70 の親しさ）、`docs/design/ACTIVITY.md`、`docs/design/CONTENT.md`。

年代（作業3。ERA.md の所属の選択の節を直す）:

- 新規: `test/era/omakase.test.js`。
- 変える既存のファイル: `src/era/events.js`（`era.agency.offer` の `omakase.pick`）、`src/era/text.js`、`params/era.json`（`omakase.agencyOffer`）、`src/era/index.js`（版）、`docs/design/ERA.md`。

夢（作業4。DREAM.md の企画の選択と夢の見直しの節を直す）:

- 新規: `test/dream/omakase.test.js`。
- 変える既存のファイル: `src/dream/choices.js`（5つの企画の話の `omakase.pick`）、`src/dream/text.js`、`params/dream.json`（`omakase.offer`）、`src/dream/index.js`（版）、`docs/design/DREAM.md`。

生活（作業5。LIFE.md の D7・D8・D9 の選択の表に「おまかせ」の列を足す）:

- 新規: `test/life/omakase.test.js`。
- 変える既存のファイル: `src/life/choices.js`（`life.job.first`、`life.money.shortfall`）、`src/life/rest.js`（`life.rest.consider`、`life.rest.return`）、`src/life/family.js`（`life.family.return`）、`src/life/text.js`、`params/life.json`（`omakase.jobFirst` ほか5つ）、`src/life/index.js`（版）、`docs/design/LIFE.md`。

画面（作業6。UI.md の D3 の上部の操作、D7 の出来事の一覧、D8 の選択の対話を直し、README の「遊び方」に1行を足す）:

- 新規: `test/ui/omakase.test.js`。
- 変える既存のファイル: `ui/app/controller.js`（操作 `toggleOmakase`、`game.act('core.omakase')`、おまかせの決定の読み上げ）、`ui/dom/observe.js`（上部の切替え、選択の対話の注記）、`ui/dom/parts.js`（出来事の行の印と理由）、`ui/app/labels.js`、`ui/style.css`、`docs/design/UI.md`、`README.md`（「遊び方」の節）。

統合（作業7）: `test/integration/omakase.test.js`（新規）、`test/integration/support.js`（おまかせを入れる人生の補助）、`test/integration/batch.js`（D9 の測定）、`docs/design/ARCHITECTURE.md`（D12 の測定の結果）。

人物の領域のコードは変えない（基本気質と方針は核が `ctx.omakase` で渡す）。

## 他の設計との関係

- 性格・RP・印象（A。EXPRESSION.md）: 「キャラの続け方を見直す」（EV65）は転換期の選択に畳んだ任意の欄で（EXPRESSION D10）、おまかせが付いた選択を決めたときは公開表現の領域が次の月初に自分の規則で決める（D6 の注）。その重みは、核が `src/core/omakase.js` から書き出す純粋な関数 `score(rule, { disposition, distance, params })` で作る（公開表現の調整値 `omakase.styleReview` は D4 と同じ形）。話題の重い局面の選択 `expression.topic.heavy`（EV14）は `omakase` を持たない（止まる。D1）。A が足す止まらない出来事・印象は、この設計に関係しない。
- 夢（DREAM）: 企画の話の重みに今の夢を使う（D4）。夢の見直しの欄は、おまかせで決めた選択には出ない（D6）。
- 内容の拡張（CONTENT）: 重い出来事は止まる（D1、CONTENT D7）。EV70 の親しさの値を変える（D8）。
- 生活（LIFE）: 活動を終える選択肢と卒業を考える選択肢は、おまかせでは選ばない（D1）。
- 年代（ERA）: 名義が替わり得る選択は止まる（D1）。別年代の人生は、おまかせを切って始まる（D2）。

## 影響範囲

- 呼出元・呼出先: 核の境界の進行と回答の処理、選択の定義の欄、操作、読取り、保存の検査。各領域は自分の選択の定義に `pick` を足すだけで、`build`・`apply` と結果の計算を変えない（EV70 の親しさの値を除く。D8）。
- 保存: `saveFormat` 3。前の版の保存は読まない（`other_version`）。
- 画面: 上部の操作に切替え、出来事の一覧の印と理由、選択の対話の注記。表示の設定（UI D13）は変えない。
- 一周の止まる回数: おまかせを入れた人生だけで減る（切ってある人生は今までと同じ。おまかせを切ったままの人生の状態は、記録の `by`・`step` の欄と `state.omakase` のほかは今と同じ）。
- 調整値: 核・活動・年代・夢・生活の `params/*.json` に `omakase.*` を足す（`paramsHash` が変わる）。活動の `occasions.motifGain` を除く。
- 変えないもの: 仕様の写し `docs/spec/`、人物のコード、各選択の発生の条件と確率、重い出来事の扱い、運用のEXE・設定・platformの保存先。
- モデルへの影響: なし（ゲームの repo の設計で、GR・WC・agent-invoker の状態と遷移を変えない）。

## 未決事項

| 論点 | 選択肢と推奨 | 決める人 | 決めるために必要なこと |
|---|---|---|---|
| 規則の値（D4） | 仮置き。遊んだ後の調整で直す | 利用者（調整の確認） | 遊んだときの感触と D9 の測定 |
| 結果の振り返りに、おまかせで決めた選択の一覧を出すか | 後の版の候補（D6） | 後の版の設計 | 遊んだときの要望 |

## 実装と確認

設計の採用後に起票する実装work（このセッションで順に行う。1つのworkは1つの所有のまとまりの変更）:

| 順 | work（題名の案） | 中身 | 先に要るもの | 試験（AT） |
|---|---|---|---|---|
| 1 | おまかせの仕組みを核に入れる | 「他の領域の設計の変更」の核、ARCHITECTURE.md の変更 | この設計の採用。A の作業1（核と領域の登録。同じ `engine.js`、`views.js`、`save.js`、`version.js`、ARCHITECTURE.md）より先（統括の順） | AT103（一部）、AT104（一部）、AT14（一部） |
| 2 | 活動の選択のおまかせと設定を生かした企画の確認 | 活動 | 1。A の作業4（同じ活動の `text.js`、`params/activity.json`）より先（統括の順） | AT106（一部）、規則の試験 |
| 3 | 事務所からの声のおまかせ | 年代 | 1 | 規則の試験 |
| 4 | 企画の話のおまかせ | 夢 | 1 | 規則の試験 |
| 5 | 生活の選択のおまかせ | 生活 | 1 | 規則の試験 |
| 6 | おまかせの切替えと記録の表示 | 画面 | 1 と、A の作業1 の採用（README）の後。A の作業5（同じ `observe.js`、`parts.js`、`controller.js`、UI.md）より先（統括の順） | AT103（一部） |
| 7 | おまかせの通しの試験と止まる回数の測定 | 統合 | 1〜6。A の作業6（全部をそろえた最後の測定）より先（統括の順）。公開表現が入っていれば、畳んだ見直しも AT104 の写しに入る | AT103、AT104、AT106（一部）、AT14（一部）、D9 の測定 |

- 3〜5 は互いに別のファイルで A の作業と重ならないので、1 の後ならいつでもよい（このセッションで順に行う）。
- 確認の方法: 各workの作業場所の直下で `node --test` がすべて通る（skipがあれば数と理由を報告に書く）。作業2〜5 は、実際の人生（固定の seed の数本）でおまかせを入れたときの理由の文を読み、言い回しの重なりと不自然な文を直してから報告する。作業6 は UI D15 のブラウザでの確認の手順に、切替え、出来事の一覧の印と理由、対話の注記、狭い画面を足して行う。作業7 は D9 の測定の結果（切ったときと入れたとき、選択ごと、重い出来事を分けて）を報告に書く。
- 設計の文書の確認（このwork）: 文書を通して読み、goal の受入条件の各行が満たされる場所を確かめた。1行目（初めは切ってあり、入れても対象外では止まる）は D1、D2 と作業1・6・7 の AT103。2行目（理由つきで記録に残り、同じ選択肢を選んだときと一致）は D3、D5、D6、D7 と作業1・7 の AT104。3行目（設定を生かした企画の効果）は D8 と作業2・7 の AT106。4行目（止まる回数の測定）は D9 と作業7。

## 実装への引き継ぎ

- 変更するファイルと関数（このrepo）:
  - 作業1: `src/core/omakase.js`（`makePickCtx(ctx, person)`、`score(rule, { disposition, distance, params })`（領域が import してよい純粋な関数として書き出す）、`drawOption(seed, decisionId, instance, picked)`、`reasonsOf`、操作 `OMAKASE_OPERATION`）。`src/core/engine.js` の `presentChoice` の後（`processDue` が 'CHOICE' を返す前）に、おまかせの判定（選択待ちを作った時点で `state.omakase.on` が真で、定義が `omakase` を持つ。入れる前に作った選択待ちはこの判定を通らないので決めない）と `resolveDecision(decisionId, optionId, { by, because })`（今の `choose` の中身を移した共通の関数）を置き、`step()` は 'CHOICE' のときと同じく返す（状態は RUNNING）。`choose` は `resolveDecision(…, { by: 'player', because: [] })` を呼び、`opLog` に回答を残すのは `player` のときだけ。`src/core/registry.js`、`state.js`、`events.js`、`save.js`、`views.js`、`version.js`、`params/core.json`、`test/core/omakase.test.js`、`test/helpers/game.js`、`test/helpers/stubAreas.js`、`docs/design/ARCHITECTURE.md`、`docs/design/PERSON.md`。
  - 作業2〜5: 各領域の選択の定義に `omakase: { pick }` を足し、`pick` は `ctx.params.omakase.<選択>[optionId]` の `rule` を `ctx.omakase.score` に渡して、条件と領域の理由を足す（D4 の表）。理由の文の textKey は `<領域>.omakase.<名前>`。作業2 は加えて `src/activity/occasions.js` の EV70 の親しさ。
  - 作業6: `ui/app/controller.js`、`ui/dom/observe.js`、`ui/dom/parts.js`、`ui/app/labels.js`、`ui/style.css`、`test/ui/omakase.test.js`、`docs/design/UI.md`、`README.md`。
  - 作業7: `test/integration/omakase.test.js`、`test/integration/support.js`、`test/integration/batch.js`、`docs/design/ARCHITECTURE.md`（D12）。 AT104 の写しの人生の回答の決まり `answerLike` は、公開表現が release にあれば、畳んだ見直しも写す: 公開表現の記録がおまかせで見直しを決めたと示す選択では、`choose` の前に `game.act('expression.style.review', …)` を同じ見直しの形（勧めていたときの「このまま続ける」を含む）で送る。
- 確認のコマンド: WCの作業場所の直下で `node --test`（全件が通り、失敗0件）。測定は `VTL_BATCH=1 node --test --test-reporter=spec test/integration/batch.js`。ブラウザの確認は `node tools/serve.js` で開き、UI D15 の手順で行う。
- 受入条件の確認方法:
  - 初めは切ってあり、入れても対象外では止まる: 作業1 の AT103（一部）（仮の領域）、作業6 の AT103（一部）（切替えの初めの表示）、作業7 の AT103（実際の領域で、止まった選択と決めた選択が D1 の表のとおり）。
  - 理由つきで記録に残り、同じ選択肢を選んだときと一致: 作業1 の記録の試験と AT104（一部）、作業7 の AT104（実際の領域の複数の seed で、おまかせの人生と、その決定と同じ選択肢を答えた人生の状態が、決めた人・理由・おまかせの状態・操作の列を除いて一致）。
  - 設定を生かした企画の効果が同じ種類の企画と同じ: 作業2 の AT106（一部）と作業7 の AT106（一部）。
  - 止まる回数を測って報告: 作業7 の一括の測定と報告。
- 実装で触らないもの: `docs/spec/`、調査資料、人物のコード、各選択の `build`・`apply` と発生の条件・確率（EV70 の親しさの値を除く）、mainの置き場所とリリースの専用worktree、運用のEXE・設定・platformの保存先、他のプロジェクト。
