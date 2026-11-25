# 人物と簡単スタート

## 目的と受入条件

- 実現すること（対応するgoalの目的）: 中の人の人物（経歴、気質、生活条件、婚姻・家族の初期状態）とVの設定（RP、キャラ設定、初期の活動形式と方針）を生成し、QS1で全初期項目を入力なしに自動で決めて、その由来（SetupProvenance）を記録する。確認カードと人物ダイジェストの文を作る。仕様の3章、30章、32章、33章、37章の初期状態の範囲。
- 受入条件（goalの受入条件と同じ内容）:
  - 入力なしで全初期項目が自動で決まり、その由来が記録される
  - 人物の固定の情報と変えられるVの設定が分かれている
  - 固定のseedでQS1の開始から最初の公開活動までを試験で確かめている

## 背景と問題

v0.1.0 の範囲（利用者、2026-11-18）は仕様21.2の段階A、21.3の段階B、21.8の1つ目（QS1とSetupProvenance）である。全体構成（[ARCHITECTURE.md](ARCHITECTURE.md)）は、この領域が `src/person/`、`params/person.json`、`test/person/` を持ち、差込口 `setup`（`quickStart`、`describe`）、`slice`、`view`、`text` で核につながること、核が `setup.person` の `startDate`・`birthDay`・`skillsInitial` と `setup.runSetup.persona` を読むこと、人物シードとVシードを分けることを決めた（D1、D2、D3、D8、D9）。活動と生活の領域は並行して設計しているので、人物とVの設定の項目の形と、他の領域が読める欄を先に決める必要がある。

前提にした事実（仕様の写し `docs/spec/` を読んで確認）:

- 人物（中の人）は開始時に決まって固定され、再抽選・ロック・編集の対象にしない。Vの設定は変えられる（33.1、33.4、37.1）。三つの入口は同じ生成器を使い、人物は人物シードで一度だけ生成する（33.2）。
- 生成の順は「人物（開始年→年齢→経歴→生活→婚姻・子供→気質→NaturalSpeech）、その後にVの設定（名前→見た目→PT→主活動→種族→職業→地位→一人称→呼びかけ・口癖）」（P-18）。
- 実行用の分布・候補・重みはパラメータ集のP-18a（`collections.initialWeights.generation`）、P-18b（`vDefaults`）、P-20（`householdInitial`）、P-14（`compatibility`）にある。すべて仮置きか推定で、調査の件数を重みにしない（33.3）。
- 経歴は就業・学習・経験・資格を分け、相対年齢で持つ（3.4、3.7、32.4、付録D.3）。BG06〜BG11・BG13は欠番で生成しない（32.1、AT136）。候補一覧には実在の人物名の列（「公開例」）がある（P-03）。
- 21.8は、BG18〜BG30を段階Dの内容拡張としている。一方で33.3は経歴を第32章と第35.3節のカテゴリから抽選するとし、P-18aの実行用データはBG18〜BG33を含めている。全体構成のD12は、BG18〜BG30の検査（AT114）を v0.1.0 の人物に割り当てた。
- 21.8は、CharacterProfileを文面に接続すること（2つ目）と、Vの設定のランダム変更・ロック・たねコード（3つ目）を後の段階にしている。全初期項目の自動決定（1つ目）には、一人称・種族・Vの職業と地位を含むVの全項目が入る（33.1、AT94）。整合表を使う抽選（AT131）とJBとBGの分離（AT130）は、D12で人物に割り当てられている。

## 決定

### D1: 人物は人物シードだけから、仕様の順で1度だけ作り、項目ごとに鍵の付いた乱数で引く

| 項目 | 内容 |
|---|---|
| 決めたこと | PersonTemplate（`setup.person`）は人物シードだけから作る。Vの設定（`setup.runSetup`）はVシードと、作った人物から作る。乱数は核の `bindRng('person', seed)` を使い、項目ごとに用途とキーを分けて引く（例 `person|startYear`、`person|practice|singing`、Vシードで `person|vSpecies`）。同じ項目で複数の値を引くときは、その項目の `stream` を使う。世界シードは使わない。生成は P-18 の順に行い、前の項目の結果を条件として使う（例: 年齢が経歴の候補を絞る）。 |
| 理由 | 人物は入口に関係なく同じシードで同じになる（33.2、AT93）。鍵の付いた乱数は引いた順番に依存しないので、ある項目の候補を足しても他の項目の値がずれない。経歴だけを入れ替えた比較（AT137）でも、練習や適性の値が同じに保たれる。Vシードを変えても人物は変わらないので、「Vの設定を変えても人物は変わらない」が構造で守られる（33.4、AT138）。 |
| 検討した他の案 | 1本の乱数列を順に引く案: 候補や条件を1つ足すと後の項目が全部ずれ、経歴だけを入れ替えた比較ができない。人物とVを同じシードで作る案: Vの設定を引き直すと人物も変わり得る。 |
| 決めた人・日付 | Claude（vtl-person）、2026-11-18。仕様33.2、33.5、P-18、全体構成D8に基づく。 |

### D2: 開始年は2016〜2026年の一様、開始日は年内の一様、年齢は18〜45歳の打ち切り正規分布とし、デビュー日を開始日にする

| 項目 | 内容 |
|---|---|
| 決めたこと | 開始年 `startYear` は2016〜2026年から一様（各1/11）。比例モードは持たない。開始日 `startDate`（日番号）はその年の各日から一様で、これをデビュー日＝最初の公開日とする（核が `run.startDate` に写す）。実年齢 `ageAtStart` は整数18〜45歳で、重み `exp(-0.5*((a-25)/6)^2)` を範囲内で正規化して1回引く（指数は核の `detmath.exp`）。誕生日 `birthDay`（日番号）は、`startDate` の時点で満 `ageAtStart` 歳になる日の範囲から一様に引く。開始時の月齢 `ageMonthsAtStart` も持つ。 |
| 理由 | 33.3とP-18、P-18aのとおり。P-18aは年齢の分布を「利用者の指定」としている。開始日をデビュー日にすれば、準備期間の扱いを v0.1.0 に入れずに済み、核の週の起点（全体構成D4）と一致する。誕生日を持てば、核が実年齢を日付から表示できる（全体構成D3の `person.birthDay`）。 |
| 検討した他の案 | 年齢を18〜45歳の一様にする案: P-18aが「先行案は使わない」としている。開始年を活動者数に比例させる案: 定義のそろった出典がなく、初期版は一様だけ（33.3、AT101）。 |
| 決めた人・日付 | Claude（vtl-person）、2026-11-18。仕様3.1、33.3、P-18、P-18a（年齢は利用者の指定）に基づく。 |

### D3: 経歴は類型を抽選し、就業・学習・経験・資格を別々の記録として相対年齢の月で持つ

| 項目 | 内容 |
|---|---|
| 決めたこと | 中の人の職業・経歴（BG）は、P-18aの14カテゴリのうち候補が成り立つもの（開始年と年齢の条件を満たすBGが1つ以上あるもの）を各1.0で抽選し、その中の成り立つBGを各1.0で抽選する。1人の主なBGは1つで、`background` に `{ id, category, kind, lifeProfile, label }`（`label` は表示名。他の領域が調整値を読めないので写す）として持つ。候補はBG01〜BG05、BG12、BG14〜BG33で、BG06〜BG11・BG13は候補に入れない。BGの種類 `kind`（`employment` 就業、`education` 学習、`experience` 経験）と生活の型 `lifeProfile` はP-18aのとおり。経歴は `career` に4つの配列で持つ: `employment`（就業）、`education`（学習・通学）、`experience`（練習と経験）、`qualifications`（資格。v0.1.0では常に空）。各記録は `startAgeMonths`、`endAgeMonths`（続いていれば `null`）を持つ。今の仕事 `work` は生活の型から決める（下の表）。 |
| 理由 | 3.7、32.4、付録D.3が、就業・学習・資格を分け、資格や学習を職歴に変換しないことを求めている（AT87）。相対年齢で持てば、別年代の比較（段階C）で経歴を写せる（3.4）。BG18〜BG30は21.8では段階Dの内容だが、33.3とP-18aの実行用データが生成の候補に含め、全体構成D12がその検査（AT114）を v0.1.0 の人物に割り当てた。候補を足すのは調整値の行を足すだけで、仕組みは変わらない。 |
| 検討した他の案 | 経歴を1つの文字列ラベルで持つ案: 期間と同時従事の検査（AT88）ができず、学習を職歴と区別できない。BG18〜BG30を後の版にする案: AT114を満たせず、会社員・接客・学生などの普通の人物が減って、VTuberに近い経験の人物ばかりになる（32.3の「経験がない人物も生成する」に反する）。 |
| 決めた人・日付 | Claude（vtl-person）、2026-11-18。仕様3.4、3.7、32.1〜32.4、33.3、P-18a、全体構成D12に基づく。 |

記録の作り方（月はすべて人物の月齢）:

| BGの種類 | BGの記録 | 今の仕事 `work` |
|---|---|---|
| `employment`（例 BG18、BG03、BG31） | `employment` に1件。始まりは `[minAge×12, ageMonthsAtStart]` から一様、続いている | 型はBGの `lifeProfile`、`backgroundId` はそのBG |
| `education`（BG12、BG21） | `education` に1件。始まりは `[max(18×12, 月齢−72), 月齢]` から一様、続いている | 型は `student`（学業とアルバイト）。`employment` にアルバイトの記録（`backgroundId: null`、型 `part_time`）を1件 |
| `experience`（BG05、BG16、BG24、BG30） | `experience` に1件（`source: 'background'`）。始まりは `[18×12, 月齢]`、終わりは `[始まり, 月齢]` から一様で、過去の経験として終わっている | 型はBGの `lifeProfile` の一般の仕事。`employment` に `backgroundId: null` の記録を1件、始まりは `[18×12, 月齢]` から一様 |

- 今の仕事の月収と週の時間は、型ごとの範囲（P-18a: salary 180,000〜280,000円・35〜45時間、shift 150,000〜240,000円・30〜45時間、student 30,000〜80,000円・25〜35時間、creative 50,000〜200,000円・20〜40時間、care 0〜60,000円・0〜10時間、homemaker 0円・0時間）から一様に引く。月収は1,000円単位にする。`student` の時間は通学とアルバイトの合計。
- 趣味の練習は、8軸ごとに年数0〜6年、年あたり20〜100時間、適性0〜1を別々に引く（P-18a）。年数が1年以上の軸だけ `experience` に記録（`source: 'hobby'`）を作る。始まりは `[12×12, 月齢−年数×12]` から一様、終わりは始まり＋年数×12。
- 検査（AT88）: すべての記録が `12×12 ≤ 始まり ≤ 終わり ≤ 月齢` にある。BGの記録の始まりはそのBGの最低年齢以上。続いている就業は1件だけ（学生のアルバイトを含む）。続いている就業と学習が重なるのは型 `student` のときだけで、週の時間の合計は `work.hoursPerWeek` 1つで持つ。
- 記録のidは種類ごとの連番で、就業 `pe1`…、学習 `pd1`…、経験 `px1`…（経歴の経験の記録が先、趣味の練習が後）。経歴の記録と趣味の練習の記録は、関係する軸 `axes` と年あたりの時間 `hoursPerYear` を持つ（関係する軸のない記録は `[]` と `null`）。
- 資格は推測しない（P-18a）。Vの職業（JB）やキャラ設定、衣装は、どの記録も作らない（AT87、AT130）。

### D4: 初期の技術は、趣味の練習と経歴の経験の時間、適性から同じ式で決め、職業による一律の加算はしない

| 項目 | 内容 |
|---|---|
| 決めたこと | 各BGに「関係する技術の軸」（0〜2軸、下の表、ゲーム設定・仮置き）を調整値として持つ。BGの記録の期間（続いている記録は開始時まで）のうち最大72か月を経験の年数とし、年あたり30〜80時間（記録ごとに一様）をその軸の経験の時間にする。各軸の初期の技術 `skillsInitial` は `5 + 適性×20 + (趣味の練習の時間 + 経歴の経験の時間)×0.08` を四捨五入し、0〜100に収めた整数とする。`skillsInitial` と適性 `aptitude`（0〜1、人物に保存するが画面には出さない）は、どちらも全体構成D3の核の軸のid（`singing`、`drawing`、`dance`、`gaming`、`talk`、`collaboration`、`planning`、`editing`）をキーにしたオブジェクトで、キーはこの順に入れる（例 `{ singing: 34, drawing: 12, … }`）。 |
| 理由 | 利用者の決定（2026-11-18、「経歴の経験を技術に足す」）。人物の説明（「イラストの仕事をしてきた」）と技術が食い違いにくくなり、仕様3.1の「技術は経験と適性から」、32.4の「職業経験は技能へ反映し得る」に合う。加算は経験の年数と時間に比例し、同じ式を通るので、職業を選んだこと自体による一律の加算ではない（P-04b、AT137の「経験系列による差だけ」）。 |
| 検討した他の案 | P-18aのとおり8軸を経歴と無関係に引く案: 最も単純だが、「イラストの仕事」の人の絵の技術が低いことがある。利用者は採らなかった。BGごとに固定の点を足す案: 仕様が禁じる職業による一律の加算になる（AT137）。 |
| 決めた人・日付 | 利用者、2026-11-18（伺いへの回答）。式の係数はP-18a、関係する軸の表と時間の幅はClaude（vtl-person）の仮置き。 |

| BG | 関係する軸 | BG | 関係する軸 |
|---|---|---|---|
| BG01 営業職の経験 | talk | BG21 大学・専門学校の学生 | なし |
| BG02 ゲーム会社勤務 | gaming、planning | BG22 子育て・家事が中心の生活 | なし |
| BG03 フリーのイラストレーター | drawing | BG23 エンジニア・プログラマー | editing |
| BG04 会社員・店舗運営 | talk、planning | BG24 歌い手・歌の投稿経験 | singing、editing |
| BG05 ゲーム実況の経験 | gaming、talk | BG25 教員・講師・研究職 | talk、planning |
| BG12 声優養成所での学習 | talk | BG26 施工管理・建築技術 | なし |
| BG14 漫画家 | drawing、planning | BG27 牧場・動物に関わる仕事 | なし |
| BG15 制作・プロデュース | planning、editing | BG28 ゲームのテスト・デバッグ | gaming |
| BG16 アイドル・歌の活動 | singing、dance | BG29 金融・投資・IT事業の運営 | planning |
| BG17 イラスト・衣装デザイン等 | drawing | BG30 セルフ受肉（モデル・素材を自作） | drawing、editing |
| BG18 事務・デスクワークの会社員 | planning | BG31 専業主婦（主夫） | なし |
| BG19 接客・販売・サービス業 | talk | BG32 作詞・作曲家 | editing |
| BG20 医療・介護・保育の仕事 | なし | BG33 作家（小説・シナリオ等） | planning |

- BG32に歌（singing）を付けないのは、P-04bが「作曲経験による歌唱の一律加算」を扱わないこととしているため。
- 技術の器（`skills`）に初期値を入れるのは核で、核は `setup.person.skillsInitial` を読む（全体構成D3）。伸びは活動が持つ。

### D5: 生活条件と婚姻・家族の初期状態は人物の一部として開始時に決め、時間とともに変わる値は生活の領域が計算する

| 項目 | 内容 |
|---|---|
| 決めたこと | 生活条件 `life`: 居住区分（地方の実家／地方都市／首都圏）、活動への思い（趣味／表現／仕事への関心）を各1.0、生活費（月60,000〜120,000円）と初期資金（100,000〜800,000円）を1,000円単位の一様で引く（P-18a）。生活費 `livingCostYen` は開始時の住まいの家賃を含む月の額で、家賃を別の値として持たない（転居の後の家賃と生活費は生活の領域が決める）。婚姻・家族の初期状態 `household`（HouseholdTemplate）は下の手順でP-20の値から決める。子供の育児負荷の時間、子供がいるときの活動時間帯、育児の費用、関係の変化は、子供の月齢とパートナーの分担比から生活の領域が計算する（人物は持たない）。家族の個人名・顔・学校・住所は作らない。 |
| 理由 | 37.1〜37.3、P-20のとおり、婚姻状態・パートナー・子供は人物の一部で、開始時に固定する。時間とともに変わる値（子の年齢に応じた負荷、関係の良好度）は生活の状態（全体構成D3の `areas.life`）なので、計算する側の生活が調整値ごと持つ（全体構成D11）。 |
| 検討した他の案 | 人物が開始時の週の育児時間も計算して渡す案: 同じ値を人物と生活が別々に持ち、子の年齢が進んだときに食い違う。 |
| 決めた人・日付 | Claude（vtl-person）、2026-11-18。仕様3.1、37.1〜37.4、P-18a、P-20に基づく。 |

婚姻・家族の手順（P-20、仮置き・推定）:

1. 既婚（パートナー同居を含む）の確率は、年齢帯の基準値（18〜24歳0.05、25〜29歳0.29、30〜34歳0.55、35〜39歳0.68、40歳以上0.70）×活動開始者の補正1.0×職業の補正。職業の補正は、BG31 専業主婦（主夫）が確率を0.95に置き換え、BG21 学生が×0.3、その他が×1.0。
2. BG22（子育て・家事が中心）は子供ありを必須にし、既婚・同居の確率を0.85、残りを子と暮らすひとり親にする（P-18aのBG22の例外）。
3. 既婚の内訳は法律婚 `married` 0.9、事実婚・パートナー同居 `partnered` 0.1。
4. 既婚でない人は、25歳以上なら0.02でひとり親（`singleParent: true`、子供あり）。既婚でない人はすべて、0.2で交際中 `dating`（パートナーと別居）、それ以外は `single`。
5. 既婚・同居の人の子供ありの確率は、18〜24歳0.30、25〜29歳0.35、30〜34歳0.55、35歳以上0.65。BG22とひとり親は子供ありで決まる。人数は1人0.45、2人0.40、3人0.15（「3人以上」を v0.1.0 では3人とする）。各子の年齢は0〜max(0, min(実年齢−20, 17))歳の一様と、0〜11か月の一様で月齢 `ageMonthsAtStart` にする。上の子から順に `nc1`、`nc2` …。
6. パートナーがいる（既婚・同居・交際中）とき: 関係の良好度 `goodness` は60〜85の整数の一様。同居なら収入区分 `incomeBand`（低・中・高を各1/3）と家事・育児の分担比 `careShare`（パートナーの分担、0.30〜0.70を0.01刻み）を持つ。交際中は両方 `null`。`birthRole`（本人／パートナー、各0.5）はパートナーがいるときだけ引き、いなければ `not_applicable`。

### D6: 基本気質と普段の言い回しは人物の固定の値とし、初期所属は年代の側で決める

| 項目 | 内容 |
|---|---|
| 決めたこと | 基本気質 `coreDisposition` は8軸（`sociability`、`caution`、`planning`、`expressiveness`、`competitiveness`、`curiosity`、`careOrientation`、`feedbackSensitivity`）を各0〜1の一様で独立に引き、小数3桁にする。BG・能力・Vから決めない。気質の検査用のハッシュ `coreDispositionHash`（核の `hashJson`）を持つ。普段の言い回し `naturalSpeech` は一人称（わたし／僕／うち／自分）と相づち（うん／なるほど／そうだね／そっか）を各1.0で引く。初期所属は人物の値にせず、年代の領域が開始設定の世界の部分で、開始の日にある架空の事務所と人物の経歴（最長の練習・経験の年数）から決める（ERA D7）。 |
| 理由 | 30.1、30.2、33.3、P-18aのとおり。気質のハッシュで、保存・境界・休止・転生の前後で気質が変わらないことを検査できる（AT72）。初期所属は人物の能力ではなく時代の側の機会なので、別年代の人生では決め直す（16.2）。 |
| 検討した他の案 | 気質を年齢や職業から決める案: 仕様が禁じている（30.2）。所属を v0.1.0 では個人だけにする案: 33.3が人物の項目として初期所属を挙げており、条件の検査（AT11）も人物にある。所属の効果（制作の支援など）を使うかは活動と生活が決める。 |
| 決めた人・日付 | Claude（vtl-person）、2026-11-18。仕様30.1、30.2、33.3、34.1、P-18a、全体構成D12に基づく。初期所属を年代の側へ移したのは ERA D7（v0.2.0）。 |

### D7: Vの設定はVシードで作り、名前はテスト用のID、見せたいキャラはQS1では自然体、主活動は経歴と開始年から決める

| 項目 | 内容 |
|---|---|
| 決めたこと | RunSetupTemplate（`setup.runSetup`）の項目と決め方は下の表のとおり。名義の名前はテスト用のIDの台帳（`VT-01`〜`VT-12`）から一様に引き、台帳のid を `persona.nameId` に持つ（名前の台帳 `names/ledger.json` の記録のid。ERA D14）。主活動は動画・Shorts・音楽・配信の4つで、Shortsは2021年以降だけ候補にする。基本の重み1、動画はBG05・BG15・BG30、音楽はBG16・BG24・BG32で×2。さらに開始年ごとの倍率 `yearWeights`（ERA D2 の時代の区分の表を年に写したもの: 動画は2016〜2017年×2、配信は2016〜2017年×0.5・2018〜2019年×1.5・2020〜2022年×1.2、音楽は2020〜2022年×1.2、Shortsは2023〜2026年×1.2。書いていない年は1）を掛ける。見た目は髪・服・色の組だけで、モデルの方式（立ち絵・2D・3D）と制作環境は年代の領域が開始設定の世界の部分で決める（ERA D4）。動画・Shorts・音楽は liveMode `off`、配信は `regular`。活動との距離感 `policy.distance` の値は、4.1の3つ（趣味 `hobby`、本業と両立 `balanced`、将来は専業志向 `career`）とする。QS1の自動の候補（P-18bの継続方針 CS93_00〜CS93_02）は `hobby` と `balanced` だけなので、v0.1.0 では `career` は生まれないが、値の型と検査は3つとも受け付ける。夢は未設定（開始前の設定で選んだときだけ、選んだ候補の規則の形。D13）、重大選択のおまかせはOFF。 |
| 理由 | 名前は利用者の決定（2026-11-18、「テスト用のID」）で、仕様21.2と全体構成D3（名義はテストID）のとおり。名称の確認（第24章）を入れる版で確認済みの名前に替える。主活動と liveMode はP-18bと4.2のとおりで、距離感の3つの値は4.1にある（P-18bとパラメータ集のJSONには `hobby` と `balanced` だけがある）。Shortsの年の条件は11.2とAT11。見せたいキャラ、夢、おまかせは33.3の初期値。見せたいキャラの選び方とランダム変更の引き方は EXPRESSION D3。 |
| 検討した他の案 | パラメータ集の開発用の仮の架空名（3件）を使う案: 画面は楽しくなるが、名称の確認がなく、同じ名前が繰り返し出る。利用者は採らなかった。 |
| 決めた人・日付 | 利用者、2026-11-18（名前）。他はClaude（vtl-person）、2026-11-18。仕様4.1、4.2、11.2、33.3、P-18、P-18bに基づく。年ごとの倍率・`nameId`・見た目からモデルの方式を外したことは ERA D2、D4、D14（v0.2.0）。 |

| 項目 | 値 | 決め方 |
|---|---|---|
| `persona` | `{ label: 'VT-07', nameId: 'NM_T07', format: 'video'｜'shorts'｜'music'｜'stream', liveMode: 'off'｜'regular' }` | 名前はテスト用のID台帳から一様。形式と liveMode は主活動から |
| `nameCandidateId` | 台帳の候補ID（`NM_T07` 等） | 同上 |
| `mainActivityId` | `CS92_00`〜`CS92_03` | 経歴と開始年による重み付きの抽選 |
| `appearance` | `{ id: 'CS91_0x', hair, outfit, color }` | P-18bの3組の髪・服・色から一様（モデルの方式は年代の世界の部分） |
| `personaStyle` | `{ primary: 'natural'｜'PT01'〜'PT36'（PT25を除く）, secondary: null｜主と違う候補 }` | QS1（引き直し0回）は既定の「自然体」（30.4、33.3）。ランダム変更では、主を `v.personaStyleDraw.naturalShare`（0.5）の割合で自然体、ほかは候補から一様に、副を `secondaryShare`（0.5）の割合で主と違う候補から一様に引く。開始前の設定で主と副を選べ、主が自然体なら副はない（EXPRESSION D3） |
| `policy` | `{ id: 'CS93_0x', distance: 'hobby'｜'balanced'｜'career', voiceTraining: true｜false }` | P-18bの3つから一様（`hobby`、`balanced` だけが出る） |
| `topics` | `{ main: 'broad', secondary: null }` | 既定の「幅広く」（4.1） |
| `characterProfile` | D8 | D8 |
| `dream` | `null` か `{ definitionId: 'D06', role: null, target: { channel: 'first' } }`（DREAM D4 の規則の形） | QS1は未設定（26.1、33.3）。開始前の設定の夢の項目で選んだ候補の規則を写す（D13） |
| `omakase` | `false` | OFF（33.7） |

- 3Dの方式は、年代の重み（黎明期に多い）で自作・制作チーム・所属先の環境付きで生まれ得る（3.5の「全員を2Dで始めない」。ERA D4）。

### D8: キャラ設定（CharacterProfile）は全項目に初期値を入れ、整合表の倍率で抽選し、文面には表示用の声だけを通して届ける

| 項目 | 内容 |
|---|---|
| 決めたこと | `runSetup.characterProfile` に CS01〜CS15 の全項目の初期値を候補IDで入れる。種族はSP01〜SP16から一様（SP17は自由入力だけ）。Vの職業（JB01〜JB30）は「1.0×種族との整合の倍率」、Vの地位（ST01〜ST16）は「1.0×種族との倍率×職業との倍率」で引く。倍率は整合表（P-14）の「自然」1.5、「ギャップとして許容」1.0（表にない組合せも1.0）、「おまかせでは選ばない」0。地位が「元○○」（ST09）なら、前の肩書き `formerTitle` をJB・ST（ST09を除く）のうち、今の職業と同じ語のものを除いた候補から一様に引く（「元料理人の料理人」にしない。自由入力の職業はその文と同じ語を除く）。一人称は CS01 の候補のうち入力の要らない14個から、「1.0×職業・地位・種族の行で自然なら1.5」で引く。呼びかけは CS02 のうち「ファンネームで呼ぶ」を除く5つから一様。口癖は既定の「なし」。ファンネーム「なし」、タグ `null`、推しマーク「なし」。挨拶・設定の誕生日と年齢・モチーフと色・口調・世界観・設定の家族はP-18bの候補から一様。文面には、人物が名義ごとに作る表示用の声（`src/person/voice.js` の `buildVoice`、差込口 `voice`。CHARACTER D2）だけを通して届け、計算には使わない。開始前の変更（固定した項目、引き直しの回数、自由入力）は CHARACTER D5 のとおりで、`generateV(params, vSeed, person, fixed)` は固定した項目の値を使い、引く項目には、先に決まった項目と固定してある項目（後に引く項目でも）との倍率を掛ける。キャラ設定から決まる値（設定上の誕生日とファンアートのタグ）は `characterFactsOf(params, characterProfile)` で解いて `runSetup.characterFacts`（後継の名義は `settings.characterFacts`）に置き、他の領域はキャラ設定の候補IDや人物の調整値を読まずにこれだけを読む（ACTIVITY D20）。 |
| 理由 | 33.1は、QS1でVの全項目に有効な初期値が入ることを求め、AT94は全初期項目の由来を求める。整合表を使う抽選（AT131）とJBとBGの分離（AT130）は、全体構成D12で人物に割り当てられている。設定は能力・人気・収支を変えない（34.4、34.12）ので、表示用の声だけを通せば、文面を変えても一周の計算は同じになる（CHARACTER D2）。固定した相手との倍率を掛ければ、固定した項目があっても「おまかせでは選ばない」組合せを引かない（AT131）。 |
| 検討した他の案 | 確認カードに出す一人称・種族・職業と地位だけを作る案: 33.1の「Vの全項目に初期値」とAT94を満たせない。文面への接続まで v0.1.0 に入れる案: 21.8の順と v0.1.0 の範囲を越え、活動のコメントと生活の出来事の文面を広く変える。 |
| 決めた人・日付 | Claude（vtl-person）、2026-11-18。声と固定した項目は Claude（vtl2-chara）、2026-11-24（CHARACTER D2、D5）。キャラ設定から決まる値は Claude（vtl2-era）、2026-11-24（CONTENT D4、ACTIVITY D20）。仕様33.1、33.3、34.2〜34.4、34.10〜34.14、P-14〜P-18b、全体構成D12に基づく。 |

- 倍率の掛け方: 当てはまる行が複数あれば掛け合わせる（自然×自然は2.25）。どれか1つが0なら0。表の文章の行（「ST05 新人×ST09 元○○」）は地位が1つなので、抽選の倍率には使わない。
- 一人称の整合表のうち、CS01の候補にない語（余、わたくし、当機）は v0.1.0 では候補にしない。わらわは「妾（わらわ）」、我は「我（われ）」に対応させる。
- 口調の整合表（古風・尊大 等）は CS11 の候補（穏やか・丁寧・くだけた）と語が違うので、口調を一様に引く。
- 設定上の誕生日・年齢・身長（CS07）の候補は36の組（1年の各月に3つの月日。年齢は「ひみつ」「千年以上」「17歳」などVの設定の書き方、身長は140〜190cm）で、一様に引く。誕生日がこの組の月日になり、`characterFacts.birthday`（設定上の誕生日の出来事。ACTIVITY D20）に渡る。候補が少ないと、ほとんどの人生の誕生日が同じ数日に偏る。
- 口癖・「ファンネームで呼ぶ」・標準の記号の推しマークは選んだときだけ使い、QS1とランダム変更では引かない（口癖は既定、推しマークの記号は重み0。CHARACTER D5、D12）。
- 自由入力の値は、候補IDの欄を `custom` にし、語を `characterProfile.custom.<欄>` に置く。名前の自由入力は `persona.nameId` と `nameCandidateId` を null にする。
- JB・STを選んでも、`career` の記録は作らない（34.10、AT130）。

### D9: 全初期項目の由来を、項目の一覧と1対1の SetupProvenance に記録する

| 項目 | 内容 |
|---|---|
| 決めたこと | `setup.provenance` は `{ entry: 'QS1'｜'QS2'｜'QS3'｜'SEED', generator, personFixedAtStart: true, playerOverrides, items, vChoices }`。`items` は下の項目のキーごとに `{ layer: 'person'｜'v', method, class, from, stats, override, kept? }` を持つ。`method` は `uniform`（一様）、`weighted`（重み付き）、`truncated_normal`（打ち切り正規）、`category_then_candidate`（カテゴリの後に候補）、`derived`（経歴からの導出）、`stat_informed_weighted`（統計を参考にした重み）、`random_consistent`（整合表に沿った抽選）、`default`（既定値）、`player`（プレイヤー入力）。`class` はパラメータ集の根拠区分（統計／推定／仮置き／ゲーム設定）、`from` は調整値の名前、`stats` は参照した統計のID。婚姻・家族は、その人に使った年齢帯の区分（25〜39歳は推定、他は仮置き）と職業の補正から決め、補正が1.0でなければ仮置きにする。項目の一覧は `src/person/items.js` の1か所に置き、生成した値と由来の両方をその一覧で検査する。 |
| 理由 | 3.8、33.1、37.2、AT94のとおり、自動で決めた値を「未入力」ではなく決め方と根拠区分を持つ確定値にする。一覧を1か所に置けば、項目を足したときに由来の書き忘れを試験で見つけられる。 |
| 検討した他の案 | 由来を人物とVの値の中に混ぜて持つ案: 核と他の領域が読む値の形が複雑になり、由来だけを表示・検査しにくい。 |
| 決めた人・日付 | Claude（vtl-person）、2026-11-18。仕様3.8、17.1、33.1、37.2、付録G.1に基づく。 |

項目の一覧（v0.1.0）:

- 人物: `startYear`、`startDate`、`ageAtStart`、`birthDay`、`background`、`work`、`career`、`aptitude`、`skillsInitial`、`life.region`、`life.motivation`、`life.livingCostYen`、`life.openingBalanceYen`、`household`、`coreDisposition`、`naturalSpeech`。初期所属とモデルの方式の由来は、年代の世界の部分 `setup.world.provenance` にある（ERA D7、D4）。
- V: `persona.label`（`persona.nameId` を含む）、`mainActivity`（`persona.format` と `persona.liveMode` を含む）、`appearance`、`personaStyle.primary`、`personaStyle.secondary`、`policy`、`topics`、`characterProfile.<CS01〜CS15の各項目と formerTitle>`、`dream`、`omakase`。
- `person.id`、`person.ageMonthsAtStart`、`person.coreDispositionHash`、`runSetup.nameCandidateId`、`runSetup.mainActivityId` は他の値から導いた補助の欄で、由来は元の項目（`ageAtStart`・`birthDay`、`coreDisposition`、`persona.label`、`mainActivity`）に含める。
- 別年代の開始設定（D11 の `setup.relocate`）は、由来の見出しに `relocated: { fromYear, toYear }` を足す。項目の決め方は元のまま。
- QS1 では `override` は常に `false`、`playerOverrides` は空。QS2・QS3・たねでプレイヤーが決めたVの項目（`pick`・`free`・`blank`）は `method: 'player'`、`class: 'プレイヤー'`、`override: true` で `playerOverrides` に並び、ロックや依存で残した項目（`kept`）は元の決め方のまま `kept: true` を足す（CHARACTER D5）。人物の項目は上書きされない（AT138）。
- `vChoices` は開始設定の入力 `choices = { entry, roll, fixed }`（世界の項目 `world.avatar.mode` の固定も含む）で、たねコードと別年代の開始設定が同じ入力から作り直すのに使う。

### D10: 確認カードと人物ダイジェストの文は人物の領域が作り、画面は受け取った文を表示する

| 項目 | 内容 |
|---|---|
| 決めたこと | `setup.describe({ params, setup })` は `{ card, digest, traits }` を返す（核の `describeSetup` から呼ばれる）。`card` は「この人の人生が始まります」の題と、人物の行（始まりの年月、年齢、住まい、仕事、家族、好み、経験）、Vの行（名前、一人称、種族、職業・地位、キャラ、主活動、夢）、「開始年の決め方: 一様［仮置き］」の行。`digest` は3〜5場面（練習の始まり、経歴の始まり、今の暮らし、始めるきっかけ、デビュー）で、各場面は年齢と1〜2文。`traits` は3〜6項目（「歌は得意」「平日は会社で働いている」「配信の経験はない」等）。開始後は読取り `person.profile` が同じ内容と、基本気質の中立的な説明3項目、経歴の一覧、家族の要約、Vの設定の表示名を返す。文は `src/person/text.js` の関数で作り、`text({ prefix: 'person.', ... })` にも登録する（textKey は `person.` で始まる）。 |
| 理由 | 2.6、3.2、32.6、33.8のとおり。文を作る関数を人物に置けば、画面は日本語を表示するだけでよい（全体構成D1、D9）。能力の点数、才能の上限、希少度、成功確率、予想の登録者は出さない（3.2、33.4）。気質は観察者にだけ概要を出す（30.1、30.2）ので、確認カードには入れない。 |
| 検討した他の案 | 画面が人物の値から文を作る案: 人物の値の形が変わるたびに画面が壊れ、全体構成D9に反する。 |
| 決めた人・日付 | Claude（vtl-person）、2026-11-18。仕様2.6、3.2、30.2、32.6、33.8、全体構成D9に基づく。 |

- 好み: 趣味の練習の時間が多い軸を2つまで（「歌、ゲーム」）。練習がなければ「これから見つける」。
- 経験: BGが経験・学習の種類ならその名前（「ゲーム実況の経験がある」）、BG05がなければ「配信の経験はない」を添える。
- 家族: 婚姻状態と子供だけを短く書く（「配偶者と子供2人（3歳、7歳）」「交際中の相手がいる」「子供1人と暮らしている」）。性別や続柄を推定する語（夫、妻、母、父）は使わない（37.1）。
- 名前は「VT-07（テスト用のID）」と書く。主活動は「編集動画（生配信はしない）」「配信（定期的に配信する）」の形。
- 確認カードを約3秒で閉じること、止める操作、ランダム変更のボタンを置かないことは画面が持つ（全体構成D12でAT92は画面）。

返す形（画面が読む）:

| 呼び方 | 形 |
|---|---|
| `describeSetup({ params, setup })` | `{ card: { title, person: [{ label, text }]（始まり・年齢・住まい・仕事・家族・好み・経験の順）, v: [{ label, text }]（名前・一人称・種族・職業・地位・キャラ・主活動・夢の順）, method }, digest: [{ age, ageText, text }]（3〜5場面、年齢の順）, traits: [文]（3〜6項目）, skills: [{ id, label, value }]（核の軸の順。「はじめの能力」の折り畳み用） }` |
| `game.view('person.profile')` | 上の4つに加えて `disposition: [文]`（気質の中立的な説明3項目）、`career: [文]`（経歴の記録を始まりの年齢の順に「24歳〜いま: …」）、`household`（家族の行と同じ文）、`children`、`v: { name, mainActivity, appearance, personaStyle, policy, topics, character: [{ label, text }] }`、`provenance: [{ key, label, how, layer }]`（全項目の由来。`how` は「一様［仮置き］」の形） |
| `text` の `person.` のキー | `person.region`、`person.motivation`、`person.distance`（`{ value }`）、`person.household`（`{ household }`）、`person.disposition`（`{ axis, value }`）。知らないキーは核が textKey のまま出す |

### D11: 人物の領域は開始設定・別年代の人物・後継の名義のVの設定だけを作り、進行中の処理を登録せず、検査だけを行う

| 項目 | 内容 |
|---|---|
| 決めたこと | `src/person/index.js` は `{ id: 'person', version, register(reg) }` を書き出し、`reg.setup({ quickStart, describe, relocate, options, reroll, pick, check, encodeSeed, decodeSeed })`、`reg.voice({ build })`、`reg.summary({ id: 'person.v', order: 30, build })`、`reg.personaInit({ build })`、`reg.slice({ init, validate })`、`reg.view({ name: 'person.profile', build })`、`reg.text({ prefix: 'person.', render })` だけを登録する。開始前の操作（`src/person/choices.js`）とたねコード（`src/person/seedcode.js`）は CHARACTER D5〜D7、声（`src/person/voice.js`）は D2、結果の節「Vとしての設定」は D1。`relocate` と `personaInit` は核が呼ぶ関数で、進行中の処理ではない。`planner`、`processor`、出来事、選択は登録しない。`slice.init` は空の `{}` を返す（`state.areas.person` に変わる値はない）。`slice.validate` は、`setup.person`・`setup.runSetup`・`setup.provenance` の形と範囲（ID が調整値の候補にあること、日付・年齢・金額・技術の範囲、`ageOn(birthDay, startDate) === ageAtStart`、記録の期間、家族の整合、文字列の長さ、由来の項目が一覧と一致すること）と、`coreDispositionHash` が気質から計算した値と一致することを確かめる。人物は核の `src/core/rng.js`、`calendar.js`、`detmath.js`、`hash.js`、`engine.js`（拒否の `RefusedError`）を import し、他の領域のファイルは import しない。 |
| 理由 | 人物の固定の情報は開始時に凍結され（全体構成D3）、変わる仕事・居住・家族は生活が持つ。読込みの検査（17.4）で開始設定の形を確かめるのは、その形を決めた人物の役目。気質のハッシュを境界ごとの検査（全体構成D5の段階9）で確かめれば、気質が進行の前後で変わらないこと（AT72）を毎回保証できる。 |
| 検討した他の案 | 人物が気質の写しや変更の履歴を `areas.person` に持つ案: v0.1.0 では開始後の変更（方針画面、33.6）を扱わないので、持つものがない。後の版で CharacterProfileHistory・StyleHistory を足すときに `areas.person` を使う。 |
| 決めた人・日付 | Claude（vtl-person）、2026-11-18。全体構成D1〜D3、D5、D9、D10、仕様17.4に基づく。`relocate` と `personaInit` は ERA D8、D10（v0.2.0）。 |

- 別年代の人物 `relocate({ params, setup, startYear })`: 開始年は開始年の候補の中で、元と違う年。開始日と誕生日を同じ年数だけずらし（2月29日は28日。開始時の満年齢と月齢が元と同じになる誕生日にする）、ほかの人物の値とVの設定は写すだけ。経歴の候補には年代で変わるサービスの名前がないので、経歴の文は置き換えない（AT88の一部。試験で確かめる）。
- 後継の名義のVの設定 `personaInit.build(ctx, { personaId, fromPersona })`: 名前はこの人生でまだ使っていない台帳の名前、見た目は前の名義と違う組、キャラ設定は開始時と同じ規則（Vシードの代わりに世界シードと名義の id から作ったシード）。返す `{ label, nameId, appearance, characterProfile, characterFacts }` を核が名義の器の `settings` に持つ。後継の名義の見せたいキャラは返さない（公開表現の領域の履歴が持ち、前の名義から引き継ぐか、転換期の見直しで選び直す。EXPRESSION D10）。人物（中の人）の値は変えない。
- `quickStart({ params, seeds, choices })` は `{ person, runSetup, provenance }` を返す純粋な関数（同じ入力から同じ出力）。核の `quickStart` がこれに `seeds` と世界の部分を足して画面に返す。`choices` はVの項目だけを固定でき、人物の入力の上書きを受け取る引数は持たない（AT138）。`choices` に始められない理由（CHARACTER D6）があれば、開始設定を作らず `RefusedError`（`errors` に理由の一覧）で拒む。
- 試験のためだけに、内部の関数 `generatePerson(params, personSeed, { pin })` が開始年・年齢・BGを固定できる（AT01、AT137、AT139）。`src/api.js` からは呼べない。

### D12: 調整値は `params/person.json` に、パラメータ集から計算に使う列だけを由来付きで写す

| 項目 | 内容 |
|---|---|
| 決めたこと | 全体構成D11の形で、下の名前の値を置く。候補の一覧は ID と計算・表示に使う列（名前、種類、年の条件、重み、関係する軸）だけを写し、「公開例」「確認できた範囲」「根拠」の本文、調査の件数は写さない。欠番のBG（BG06〜BG11・BG13）は `background.retiredIds` に記録し、候補に入れない。 |
| 理由 | AGENTS.md と全体構成D11のとおり、使う値を設計で選び、由来と一緒に置く。実在の人物名の列を写さなければ、ゲームの人物生成データに実在名が入らない（AT89）。 |
| 検討した他の案 | `docs/spec/params.json` の該当の部分を丸ごと写す案: 実在名の列が入り、AT89に反する。 |
| 決めた人・日付 | Claude（vtl-person）、2026-11-18。AGENTS.md、全体構成D11、仕様付録H、パラメータ集0.1〜0.3に基づく。 |

| 名前 | 値 | 由来・区分 |
|---|---|---|
| `start.years`、`start.yearWeightMode` | 2016〜2026、`uniform` | P-18 開始年・仮置き（暫定） |
| `age.min`、`age.max`、`age.mean`、`age.sd` | 18、45、25、6 | P-18、P-18a 実年齢・仮置き（暫定） |
| `background.categories` | 14カテゴリと候補（ID、名前、種類、生活の型、最低年齢、年の範囲、重み1.0、関係する軸） | P-18a、P-03、P-04（名前）・仮置き（暫定）、関係する軸は PERSON D4・ゲーム設定（暫定） |
| `background.retiredIds` | BG06〜BG11、BG13 | P-03（CH49）・欠番 |
| `background.experienceHoursPerYear`、`background.experienceMaxMonths` | 30〜80、72 | PERSON D4・仮置き（暫定） |
| `background.educationMaxMonths`、`background.adultAge` | 72、18 | PERSON D3（続いている学習の最大の月数、経歴の記録の始まり）・ゲーム設定、仕様3.1 |
| `work.profiles`、`work.incomeStepYen` | P-18aの6つの型、1000 | P-18a・仮置き（暫定）、刻みは PERSON D3・ゲーム設定 |
| `practice.*`、`skill.*` | 開始12歳、0〜6年、20〜100時間、適性0〜1、基準5、適性×20、時間×0.08、上限100 | P-18a・仮置き（暫定） |
| `skills.axes`、`skills.labels` | 核の軸のid（全体構成D3、P-22の順）と表示名（歌、絵、ダンス、ゲーム、トーク、コラボ、企画、編集） | 全体構成D3、P-22、P-17a・ゲーム設定 |
| `life.regions`、`life.motivations`、`life.livingCostYen`、`life.openingBalanceYen`、`life.moneyStepYen` | 3区分、3つ、60,000〜120,000、100,000〜800,000、1000 | P-18a・仮置き（暫定） |
| `household.*` | D5の値（年齢帯の基準値、活動開始者の補正、職業の補正、内訳、交際中、ひとり親、子供の有無・人数・年齢、分担比、収入区分、birthRole、良好度） | P-20・推定／仮置き（暫定）。BG22はP-18a |
| `disposition.axes` | 8軸、0〜1の一様 | P-18a・仮置き |
| `naturalSpeech.*` | 一人称4つ、相づち4つ | P-18a・仮置き |
| `v.nameLedger` | テスト用のID `VT-01`〜`VT-12` | PERSON D7・ゲーム設定（利用者、2026-11-18） |
| `v.appearance`、`v.mainActivity`、`v.policy` | P-18bの候補（ID、値、年の条件、経歴の倍率） | P-18b・仮置き |
| `v.personaStyleDefault`、`v.topicsDefault` | `natural`、`broad` | P-18、30.4、4.1・ゲーム設定 |
| `v.personaStyles` | 見せたいキャラの35候補（PT01〜PT24、PT26〜PT36）の id・名前・中立的な意味、PT08・PT09・PT12 の言い換えの名前。並びはたねコードの候補の番号（主は先頭に自然体、副は先頭になし） | 30.4、35.2、P-01、P-02・ゲーム設定（公開表現の候補表 `styles` の写し。公開表現の試験が照合する。EXPRESSION D3） |
| `v.personaStyleDraw` | `{ naturalShare: 0.5, secondaryShare: 0.5 }` | EXPRESSION D3・仮置き |
| `v.species`、`v.occupations`、`v.statuses` | SP01〜SP16、JB01〜JB30、ST01〜ST16（ID と名前、ST09の前の肩書きの要否） | P-12、P-13、P-16・仮置き |
| `v.compat.*` | 倍率（1.5／1.0／0）、種族の行（自然・選ばない）、職業×地位の組（自然・選ばない）、一人称の行 | P-14・仮置き |
| `v.firstPerson`、`v.call`、`v.catchphraseDefault` | CS01の14個、CS02の5つ、「なし」 | P-15、P-18・仮置き |
| `v.greeting`、`v.profile`、`v.motif`、`v.tags`、`v.mark`、`v.speech`、`v.world`、`v.family`、`v.fanName` | P-18bの候補。`v.tags` はタグなし（重み3）と、ファンアートのタグを持つ3つ（各重み1）の候補 | P-18b・仮置き |
| `v.fanArtTags` | ファンアートのタグの語（名前の台帳のテスト用のID `NM_A01`〜`NM_A03`。`v.tags` の候補の `fanArt` と同じ語） | CONTENT D4・仮置き |
| `v.dreams` | 夢の候補20件（D13。id、題、開始設定に写す規則の形）。並びはたねコードの候補の番号 | DREAM D2、D4 の写し・ゲーム設定（試験で `params/dream.json` と夢の領域の規則と照合する） |
| `v.limits` | 名前24、世界観120、一人称8、呼びかけ12、ファンネーム・口癖・種族16、挨拶・タグ24、家族60、職業・地位16文字 | 3.3、P-17b、34.14・ゲーム設定（検査に使う） |

### D13: 開始時の夢は開始前の設定の夢の項目で選び、選んだ候補の規則を `runSetup.dream` に写す

| 項目 | 内容 |
|---|---|
| 決めたこと | 開始前の設定の項目に夢 `v.dream`（「詳しい設定」の項目。ロックの組に入らない）を置く。候補は夢の12候補と公演の役割の組の20件（調整値 `v.dreams`）で、公演の夢（D01〜D04）は役割（`solo`・`unit`・`appear`）ごとに1件（id は `D01.solo` の形）、ほかは夢の id と同じ。並びはたねコードの候補の番号。各候補は題（公演の夢は役割の名前を括弧で添える）と、開始設定に写す規則の形 `{ definitionId, role, target }`（DREAM D4）を持つ。`pickSetupItem({ key: 'v.dream', id })` は選んだ候補の規則を `runSetup.dream` に写し、由来をプレイヤーの選択（`method: 'player'`、`override: true`）にする。`blank: true` は未設定に戻す（固定を消し、由来は既定に戻る）。夢は乱数を使わないので、選んでもほかのVの項目と世界の部分は変わらない。ランダム変更はロックに関係なく夢を残し、QS1と、未設定のままのランダム変更は夢を決めない。夢はたねコードに入る（自由入力はない）。固定の誤り（候補にない id、自由入力、空欄の固定、`kept` の固定）は始める前に拒む。`setupOptions` の夢の項目は `group: null`、`blank: true`、候補は `{ id, text: 題 }`。`slice.validate` は、`runSetup.dream` が未設定で夢の固定がないか、固定した候補の規則と同じことを確かめ、規則の中身は夢の領域が確かめる。確認カードの夢の行は候補の題（未設定は「まだ決めていない」）。 |
| 理由 | 33.3の夢の初期値は未設定で、26.2は開始時の候補を順位付けせず、未選択を許す。夢の自動の値は未設定なので、ランダム変更で夢を引き直すと、選んだ夢を黙って消すことになる（33.4の「黙って値を変えない」）。33.5はたねコードに上書きした項目の候補IDを入れ、RunSetupTemplateを再現する。人物の差込口には人物の調整値だけが渡るので、候補の並び・題・規則を人物の調整値に写し、試験で夢の調整値と夢の領域の規則と照合する（年代のモデルの方式の候補 `v.seedWorldItems` と同じ扱い）。写しが人物の調整値にあるので、夢の候補が変わるとたねコードの生成器の印も変わり、別の候補の表のたねを黙って別の夢にしない。役割を候補の id に含めると、項目ごとの変更・確認・たねコードを、ほかの項目と同じ仕組みで扱える。 |
| 検討した他の案 | 夢をロックの「Vの設定」の組に入れる案: 組を解いたランダム変更で、選んだ夢が未設定に戻る。役割を別の欄で渡す案: 核の `pickSetupItem` は `{ key, id \| text \| blank }` だけを人物に渡す。人物が夢の調整値を読む案: 人物の差込口に夢の調整値は渡らない。 |
| 決めた人・日付 | Claude（vtl2-dream）、2026-11-24。仕様26.1、26.2、33.3〜33.5、DREAM D4、D5、CHARACTER の「他の設計との関係」（夢の項目の組は範囲Bが決める）に基づく。 |

## 他の領域に渡すもの

開始設定は開始時に凍結される（全体構成D3）。他の領域は `ctx.state.setup.person`、`ctx.state.setup.runSetup` を読むだけで、書かない。日付は核の日番号、金額は整数の円、月齢は人物の月齢（相対年齢）。下の表にない欄を読まない（読みたい欄が出たら、人物の設計に足してから読む）。

`setup.person`（PersonTemplate、人物シード）:

| 欄 | 中身 | 読む領域 | 使い方の約束 |
|---|---|---|---|
| `id` | `ps1` | 全部 | 対象idとして使える |
| `startYear` | 2016〜2026 | 活動、生活 | 年代の条件（形式の解禁など） |
| `startDate` | デビュー日＝最初の公開日（日番号） | 核、活動 | 核が `run.startDate` に写す。活動はこの日に最初の公開物を出す |
| `birthDay` | 誕生日（日番号） | 核、生活 | 実年齢は核の `ageOn(birthDay, 日)` |
| `ageAtStart`、`ageMonthsAtStart` | 開始時の満年齢、月齢 | 生活 | |
| `background` | `{ id, category, kind, lifeProfile, label }` | 生活 | 仕事の型と文面。活動は読まない（技術は `skillsInitial` に入っている） |
| `work` | `{ profile: 'salary'｜'shift'｜'student'｜'creative'｜'care'｜'homemaker', backgroundId, monthlyIncomeYen, hoursPerWeek }` | 生活 | 開始時の本業・通学の収入と週の時間。転職・退職の後は生活の状態が正 |
| `career` | `{ employment, education, experience, qualifications }`（D3の記録） | 生活、年代、公開表現 | 文面と出来事の条件だけ（年代は初期所属の練習年数の条件。ERA D7。公開表現は `experience` の `axes` だけを、好きな話題の出来事の条件に使う。EXPRESSION D6）。記録から技術を計算し直さない |
| `aptitude` | 核の軸のidをキーにしたオブジェクト、各0〜1 | 活動 | 使うなら伸びの速さだけに使い、画面に出さない。使わなくてもよい |
| `skillsInitial` | 核の軸のidをキーにしたオブジェクト、各整数0〜100 | 核 | 核が器 `skills` の初期値とデビュー時の値にする |
| `life` | `{ region: 'regional_family_home'｜'regional_city'｜'metropolitan_area', motivation: 'hobby'｜'expression'｜'professional_interest', livingCostYen, openingBalanceYen }` | 生活（初期資金は核。下の「核に求めること」） | `livingCostYen` は開始時の住まいの家賃を含む月の生活費。首都圏の人には上京の出来事を作らない（3.5） |
| `household` | `{ status: 'single'｜'dating'｜'married'｜'partnered', singleParent, partner: null｜{ id: 'np1', cohabiting, incomeBand: 'low'｜'mid'｜'high'｜null, careShare: 0.30〜0.70｜null, goodness: 60〜85 }, children: [{ id: 'nc1', ageMonthsAtStart }], birthRole: 'self'｜'partner'｜'not_applicable' }` | 生活 | 生活が `areas.life` の HouseholdState の初期値にする。育児の時間・費用・活動時間帯は生活の調整値で計算する |
| `coreDisposition`、`coreDispositionHash` | 8軸0〜1、検査用のハッシュ | 活動、生活、公開表現、核（読むだけ。核はおまかせの決め方で `ctx.omakase` に写して渡す。OMAKASE D3） | 文面や選択の傾向に使ってよいが、登録者・再生・技術・収支の倍率にしない（30.2、30.5） |
| `naturalSpeech` | `{ firstPerson, acknowledgement }` | 公開表現 | 素がにじむ出来事（EV56、EV69）の一言にだけ使う（公開された場面の発言として記録の引数に入る。EXPRESSION D7）。声には入れない |

`setup.runSetup`（RunSetupTemplate、Vシード）:

| 欄 | 中身 | 読む領域 | 使い方の約束 |
|---|---|---|---|
| `persona` | `{ label: 'VT-07'（自由入力なら書いた名前）, nameId（自由入力なら null）, format: 'video'｜'shorts'｜'music'｜'stream', liveMode: 'off'｜'regular' }` | 核、活動、年代 | 核が名義・チャンネルを作る。形式の名前はP-22の `formats` の名前と同じ。年代は形式で得意形式の合う事務所を選ぶ |
| `appearance` | `{ id, hair, outfit, color }` | 画面 | モデルの方式は年代の世界の部分 `setup.world.avatar` と `ctx.world` |
| `policy` | `{ id, distance: 'hobby'｜'balanced'｜'career', voiceTraining }` | 活動、生活、核（`distance` だけ。おまかせの決め方。OMAKASE D3） | `distance` は4.1の活動との距離感（趣味／本業と両立／将来は専業志向）。QS1は `hobby` と `balanced` だけを作るが、3つとも受け付ける。`voiceTraining` はボイトレの習慣（4.1、4.3、P-22 `lesson`） |
| `topics` | `{ main: 'broad', secondary: null }` | 活動（使うなら） | |
| `personaStyle` | `{ primary, secondary }`（D7） | 公開表現 | 最初の名義の見せ方。以後の見せ方（見直しと後継の名義）は公開表現の領域の履歴にある（EXPRESSION D2、D10）。計算に使わない |
| `characterProfile` | CS01〜CS15の候補IDと `formerTitle`。自由入力の欄は `custom` で、語は `custom.<欄>` | 画面（人物の読取り経由）。文面は声（核の `voiceOf`）を通す | 計算に使わない（34.4、34.12）。他の領域は読まず、声の語だけを使う（CHARACTER D2） |
| `characterFacts` | `{ birthday: 'MM-DD'｜null, fanArtTag: 文字列｜null }`。キャラ設定から決まる値で、設定上の誕生日（CS07 の候補の月日。自由入力の設定は年齢だけなので null）と、ファンアートのタグ（CS09 の候補の語か自由入力の語。なければ null） | 活動（設定上の誕生日とファンアートの出来事。ACTIVITY D20） | 人物が `characterProfile` と同時に作り、検査で `characterProfile` と同じ中身であることを確かめる。他の領域はキャラ設定の候補IDや人物の調整値を読まず、この値だけを読む。記録の条件にだけ使い、計算に使わない（AT105） |
| `dream` | `null` か `{ definitionId, role, target }` | 夢 | 夢の領域の `slice.init` が今の人生の id に解いて最初の夢にし、規則の中身を確かめる（DREAM D4）。別年代の開始設定はそのまま写す |
| `omakase` | `false` | なし | |

人物が持たないもの（生活が決める）: 友人など繰り返し登場する人物（10.2）、転居の後の家賃と生活費、時間とともに変わる育児の負荷と活動時間帯、関係の良好度と緊張度の変化、転職・上京の後の仕事と居住。

## 核に求めること

人物の実装の前に、核の作業で次があることを前提にする。核のファイルは人物が編集しない。統括が受け入れ、核が作業2で全体構成に書き込む。

| 求めること | 理由 |
|---|---|
| 初期資金: `startRun` が `setup.person.life.openingBalanceYen` を台帳の初期の資金にする（核が読む欄に `person.life.openingBalanceYen` を足す） | 全体構成D3で核が読む欄に初期資金がなく、台帳（D4）は核が持つ。生活の `slice.init` で「その他」の収入として記入する方法もあるが、資金の始まりの値は核が一か所で持つのが単純 |
| `setup.quickStart` の呼出しの形: `quickStart({ params, seeds })`（`params` は人物の調整値、`seeds` は `{ person, v, world }`） | 人物が `bindRng('person', seeds.person)` と `bindRng('person', seeds.v)` を自分で作る |
| `setup.describe` の呼出しの形: `describe({ params, setup })` | ゲームを作る前（確認カード）に呼ぶため、`ctx` なしで呼べる形 |
| `slice.validate` が状態全体（`setup` を含む）と人物の調整値を受け取る | 開始設定の検査（D11）のため |
| `README.md` の「文書」に `docs/design/PERSON.md` への参照を足す | README は核の持ち物（全体構成D1） |

## 影響範囲

- 新しく作るファイル（この領域の持ち物、全体構成D1）: `src/person/` の各ファイル、`params/person.json`（核が作る空の入口を埋める）、`test/person/*.test.js`。この文書 `docs/design/PERSON.md` を足す。
- 活動と生活の設計は、上の「他の領域に渡すもの」の欄を読む。活動は最初の公開物を `setup.person.startDate` に出す（全体構成D3）。
- 核には「核に求めること」の5点を統括を通して伝える。核のファイル、他の領域のファイル、仕様の写し `docs/spec/` は変えない。
- 運用のEXE、設定、platformの保存先、他のプロジェクトには触れない。
- モデルへの影響: なし（ゲームのrepoの設計で、GR・WC・agent-invokerの状態と遷移を変えない）。

## 未決事項

| 論点 | 選択肢と推奨 | 決める人 | 決めるために必要なこと |
|---|---|---|---|
| 実際の名前（確認済みの名前の台帳） | 名称の確認（第24章）を入れる版でテスト用のIDを替える | 後の版の設計 | 名称の確認の手順と台帳 |
| QS2・QS3、Vの設定のランダム変更・ロック、たねコード、CharacterProfileの文面への接続と変更の履歴 | 21.8の2つ目と3つ目の版。今回の項目の一覧（D9）と生成の順（D1）はそのまま使える | 後の版の設計 | なし |

## 実装と確認

設計の採用と、核の作業「状態と境界の進行を作る」の採用の後に起票する実装work（同じセッションで行う）:

| 順 | work（題名の案） | 中身 | 先に要るもの | 試験（AT） |
|---|---|---|---|---|
| 1 | 人物とVの設定を自動で決め、由来を記録する | `params/person.json`、`src/person/` の生成（人物、経歴と技術、生活と家族、気質、Vの設定、キャラ設定と整合表）、項目の一覧と由来、`quickStart`、`slice.validate`、`index.js` の登録 | この設計と核の作業2の採用 | AT01、AT02（一部: 自動の値のまま確定できる）、AT11（一部）、AT72（一部: 検査とハッシュ）、AT87、AT88（一部）、AT89、AT93（一部）、AT94、AT114、AT130、AT131、AT136（一部）、AT137、AT138（一部: 人物の値）、AT139 |
| 2 | 確認カードと人物ダイジェストの文を作り、QS1から最初の公開までを試す | `src/person/text.js`、`describe`、読取り `person.profile`、`text` の登録、QS1の開始から `startRun` と最初の公開までの試験 | 1 | AT02、AT72（一部: 進行の前後）、AT101、AT138（一部: 表示）、受入条件の3行目 |

試験の中身（`test/person/`、名前はAT番号で始める）:

- AT01: 開始年を固定した生成で2016〜2026の各年の人物ができ、seedを順に調べると全年が出る。
- AT02: QS1の開始設定のどの項目も有効な値で、`startRun` が上書きなしに受け付ける。
- AT11（一部）: 1万人の生成で、Shortsは2021年以降だけ、小規模の所属は2017年以降、大手は2018年以降だけ。
- AT72（一部）: 境界を進め、保存・読込みした前後で `coreDisposition` と `coreDispositionHash` が同じで、検査が通る（仕事の変更・休止の前後は、生活の実装後に核の通しの試験で確かめる）。
- AT87、AT130: 経歴が4つの配列に分かれ、資格は空。JB11（医師・看護師の設定）を含むどのJBでも `career` が変わらない（Vシードだけを変えても人物が同じ）。
- AT88（一部）: 1万人で、記録の期間・最低年齢・続いている就業の数・学業との重なりがD3の検査を満たす（別年代の置換は段階C）。
- AT89: `params/person.json` と `src/person/` に、`docs/spec/params.json` の「公開例」の名前と、写さない列名（公開例、確認できた範囲）が1つも出ない（試験だけが仕様の写しを読む）。
- AT93（一部）: 同じseedから同じ人物とVの設定になる。Vシードと世界シードを変えても人物は変わらない。
- AT94: 項目の一覧の全項目に由来があり、由来の項目と生成した値の項目が一致する。
- AT101: 開始年の重みの型が `uniform` だけで、確認カードに「一様［仮置き］」が出る。
- AT114: 2万人の生成でBG18〜BG30がそれぞれ1回以上出て、その重みの由来が仮置きと記録される。
- AT131: 10万回のVの設定の生成で、整合表の「おまかせでは選ばない」組合せが一度も出ない。
- AT136（一部）: 調整値の候補とどの生成結果にもBG06〜BG11・BG13が出ない（旧保存の表示は範囲外）。
- AT137: 同じseedでBGだけをBG31〜BG33と他のBGに固定した比較で、練習の記録と適性は同じで、技術の差はBGの経験の記録の時間による差（D4の式）だけ。関係する軸のないBGどうしでは技術が完全に同じ。
- AT138（一部）: 婚姻・家族を変える引数が `quickStart` にない。Vシードだけを変えても `household` が同じ。確認カードと `person.profile` に家族の行がある。
- AT139: 年齢帯ごとに2万人（合計10万人）の婚姻・家族の生成で、職業の補正が1.0の人の既婚の割合が年齢帯の基準値から±2ポイント以内、BG31の既婚の割合が90%以上、BG31以外にも既婚で子供ありの人がいる。（P-20の職業の補正があるため、年齢帯の全員の割合は基準値と一致しない。補正のない人で基準値と比べる。）
- 受入条件の3行目（作業2）: 固定のseedで、`quickStart` → `describeSetup` → `startRun` → 最初の `advance()` までに、デビュー日に最初の公開物が公開され、名義の形式と liveMode が開始設定と同じ（核の試験用の仮の活動を使う。実際の活動の領域での同じ確認は核の作業4のAT91）。

確認の方法: 各workの作業場所の直下で `node --test` がすべて通る。10万人の生成の試験の時間を報告に書く。

この設計のworkの確認: 文書を通して読み、goalの受入条件の各行を確かめた（1行目はD9と実装work 1のAT94・AT02、2行目はD1・D7とAT93・AT138、3行目は実装work 2の試験）。

## 実装への引き継ぎ

- 変更するファイルと関数（このrepo。すべてこの領域の持ち物）:
  - work 1: `params/person.json`（D12の全項目）。`src/person/index.js`（`register`）、`src/person/items.js`（項目の一覧と由来の型）、`src/person/person.js`（`generatePerson(params, personSeed, { pin })`: 開始年月日と年齢、BGの抽選、経歴の記録、技術、生活、家族、気質、言い回し、所属）、`src/person/household.js`（D5の手順）、`src/person/vsetup.js`（`generateV(params, vSeed, person)`: 名前、見た目、主活動、方針、キャラ設定、整合表の倍率）、`src/person/quickstart.js`（`quickStart({ params, seeds })`、由来の組立て）、`src/person/validate.js`（D11の検査）。`test/person/generate.test.js`、`test/person/vsetup.test.js`、`test/person/params.test.js`、`test/person/validate.test.js`。
  - work 2: `src/person/text.js`（文と表示名）、`src/person/describe.js`（`describe({ params, setup })`、`person.profile` の読取り）、`index.js` への `view` と `text` の登録、`test/person/describe.test.js`、`test/person/start.test.js`（核の補助 `makeGame`、`test/helpers/stubAreas.js` を使う）。
- 確認のコマンド: WCの作業場所の直下で `node --test`。全件が通り、失敗0件で通ったと判断する。
- 受入条件の確認方法:
  - 入力なしで全初期項目が自動で決まり、由来が記録される: work 1 の AT94、AT02。
  - 人物の固定の情報と変えられるVの設定が分かれている: work 1 の AT93（Vシードを変えても人物が同じ）、AT138、AT130。
  - 固定のseedでQS1の開始から最初の公開活動まで: work 2 の `start.test.js`。
- 実装で触らないもの: `docs/spec/`、核と他の領域のファイル（全体構成D1の表）、`README.md`（核の持ち物）、mainの置き場所とリリースの専用worktree、運用のEXE・設定・platformの保存先。
