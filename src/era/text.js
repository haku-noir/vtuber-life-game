// 年代の領域の文章（ERA D7、D15）。保存には引数だけを入れ、表示のときに日本語の文にする。
// 名前は台帳のテスト用のIDだけを使い、実在の名前を書かない。Shorts の解禁は「ゲーム上の仮の時期」と書く。

const SIZE = { small: '小さな事務所', mid: '中くらいの事務所', large: '大きな事務所' };
const STRENGTH = { stream: '配信', video: '動画', music: '音楽', mixed: '幅広い活動' };
const pct = (x) => `${Math.round(x * 100)}%`;
const UPDATE = { update: '3Dモデルを新しくした', fullbody: '全身の動きを取れるようになった', studio: '収録の環境を整えた' };

const TEXTS = {
  'era.start.agency': (a) => `${a.agency}（${SIZE[a.size] ?? ''}）からデビューした。`,
  'era.agency.stage': (a) => (a.grew ? `所属先の${a.agency}が大きくなった。` : `所属先の${a.agency}の規模が小さくなった。`),
  'era.model.provided': (a) => `${a.agency}の支援で3Dモデルが用意され、お披露目をした。`,
  'era.model.update': (a) => `${UPDATE[a.kind] ?? '3Dの環境を整えた'}。`,
  'era.unlock.shorts': () => '短い縦型の動画の新しい公開先が使えるようになった（ゲーム上の仮の時期）。',
  'era.audition.result': (a) => (a.passed ? `${a.agency}のオーディションに合格した。新しい名義の準備に入る。` : `${a.agency}のオーディションの結果は届かなかった。今の活動を続ける。`),

  'era.c.offer': (a) => `${a.agency}から所属の声がかかった`,
  'era.c.offer.situation': (a) => `${STRENGTH[a.strength] ?? ''}に強い小さな事務所の${a.agency}から、所属しないかと声がかかった。`,
  'era.c.offer.join': () => '所属する（名義は今のまま）',
  'era.c.offer.keep': () => '今のまま個人で続ける',
  'era.c.audition': (a) => `${a.agency}のオーディションの募集`,
  'era.c.audition.situation': (a) => `${SIZE[a.size] ?? '事務所'}の${a.agency}（${STRENGTH[a.strength] ?? ''}に強い）が、新しい名義の募集をしている。`,
  'era.c.audition.apply': () => '応募する',
  'era.c.audition.keep': () => '今の活動を続ける',
  'era.c.independence': (a) => `${a.agency}との契約を考える`,
  'era.c.independence.situation': (a) => `${a.agency}に所属して${a.months}か月がたった。このまま続けるか、所属を離れるかを考えている。`,
  'era.c.independence.stay': () => '所属を続ける',
  'era.c.independence.leave': () => '独立する（名義は今のまま）',
  'era.c.independence.reborn': (a) => `独立して、新しい名義で個人として始め直す（準備${a.months}か月）`,
  'era.c.independence.seek': (a) => `独立して、次の所属先を探す（${a.months}か月）`,
  'era.c.dissolve': (a) => `所属先の${a.agency}が活動を終えた`,
  'era.c.dissolve.situation': (a) => `所属していた${a.agency}が活動を終え、所属が終わった。これからの活動を決める。`,
  'era.c.dissolve.continue': () => '同じ名義で個人として続ける',
  'era.c.dissolve.seek': (a) => `同じ名義で続けながら、次の所属先を探す（${a.months}か月）`,
  'era.c.dissolve.reborn': (a) => `新しい名義で始め直す（準備${a.months}か月）`,
  'era.c.dissolve.quick': (a) => `新しい名義で個人として準備する（${a.months}か月）`,
  'era.c.dissolve.slow': (a) => `しばらく休んでから新しい名義で始める（${a.months}か月）`,

  'era.fact.agency': (a) => `${SIZE[a.size] ?? '事務所'}で、${STRENGTH[a.strength] ?? ''}に強い。`,
  'era.fact.samePersona': () => '名義・チャンネル・登録者は今のまま。',
  'era.fact.newPersona': (a) => `今の名義の活動を終え（告知は「活動を終えます」だけ）、新しい名義の準備に${a.months}か月かかる。登録者は引き継がない。`,
  'era.fact.costShare': (a) => `制作費の${pct(a.share)}を事務所が支える。`,
  'era.fact.receiptShare': (a) => `売上のうち本人が受け取る割合は${pct(a.share)}になる。`,
  'era.fact.noLiveForced': () => '所属しても、配信を始めることは求められない。',
  'era.fact.noChange': () => '今の暮らしと活動は変わらない。',
  'era.fact.selection': (a) => `選考には${a.weeks}週ほどかかる。その間も仕事と暮らしは続く。`,
  'era.fact.ifPassed': (a) => `合格すると、今の名義を区切り、事務所の新しい名義で${a.months}か月ほど準備に入る。`,
  'era.fact.ifFailed': () => '落ちても今の活動は続く。',
  'era.fact.rightsSelf': () => '支援の契約なので、名義は本人のもの。',
  'era.fact.rightsAgency': () => '専属の契約なので、離れると今の名義では続けられない。',
  'era.fact.rightsReturn': () => '契約により、名義・作品・チャンネルは本人が続けて使える。',
  'era.fact.rightsRetained': () => '契約により、名義は事務所に残り、今の名義では続けられない。',
  'era.fact.seek': (a) => `${a.months}か月の間、事務所からの声やオーディションに出会いやすくなる。`,

  'era.summary.title': () => '所属と時代',
  'era.summary.start': (a) => `${a.year}年（${a.period}）に始めた。最初は${a.affiliation}、モデルは${a.model}。`,
  'era.summary.unlock': () => '活動の途中で、短い縦型の動画の公開先が使えるようになった（ゲーム上の仮の時期）。',
  'era.summary.future': () => '2026年10月より後の年表は、架空の将来の出来事。',
  'era.h.join': (a) => `${a.agency}に所属した（支援の契約）。`,
  'era.h.leave': (a) => (a.seek ? `${a.agency}を離れ、次の所属先を探し始めた。` : `${a.agency}を離れて独立した。`),
  'era.h.leave_reborn': (a) => `${a.agency}を離れ、新しい名義で始め直すことにした。`,
  'era.h.dissolved': (a) => `所属していた${a.agency}が活動を終えた。`,
  'era.h.audition_apply': (a) => `${a.agency}のオーディションに応募した。`,
  'era.h.audition_failed': (a) => `${a.agency}のオーディションは通らなかった。`,
  'era.h.audition_passed': (a) => `${a.agency}のオーディションに合格し、新しい名義の準備に入った。`,
  'era.h.stage': (a) => `${a.agency}が${SIZE[a.to] ?? a.to}になった。`,
  'era.h.model_provided': (a) => `${a.agency}の支援で3Dモデルが用意された。`,
  'era.h.model_update': (a) => `${UPDATE[a.kind] ?? '3Dの環境を整えた'}。`,
};

export function render(textKey, args) {
  const f = TEXTS[textKey];
  return f ? f(args ?? {}) : textKey;
}

export const TEXT_KEYS = Object.freeze(Object.keys(TEXTS));
