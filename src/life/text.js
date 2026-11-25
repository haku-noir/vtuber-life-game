// 生活の文章（LIFE D5）。人は役割の言葉で呼び、名前・学校・勤務先・住所・地名（首都圏・地方都市・実家のほか）を作らない。
// 文面に「正解」「減点」「評価」、性別を決め付ける続柄の語を使わない（試験で検査する）。

export const PROFILE_LABELS = Object.freeze({
  salary: '会社勤め',
  shift: 'シフト制の仕事',
  student: '学生（アルバイトあり）',
  creative: '創作の仕事',
  care: '家族のケアが中心',
  homemaker: '家事が中心',
  parttime: 'アルバイト',
  none: '活動に専念',
});

export const REGION_LABELS = Object.freeze({
  regional_family_home: '地方の実家',
  regional_city: '地方都市',
  metropolitan_area: '首都圏',
});

export const SLOT_LABELS = Object.freeze({
  weekdayDaytime: '平日の日中',
  evening: '夕方',
  night: '夜',
  earlyMorning: '早朝',
});

const ORIGIN_LABELS = Object.freeze({
  old: '昔からの友人',
  work: '職場で知り合った友人',
  hobby: '趣味で知り合った友人',
  met: '知り合った人',
  start: 'パートナー',
});

const HIATUS_LABELS = Object.freeze({
  rest: '休養のための休止',
  family: '家族を迎えるための休止',
  consider: 'これからを考えるための休止',
});

export function hiatusLabel(kind) {
  return HIATUS_LABELS[kind] ?? '休止';
}

export function personLabel(x) {
  if (x.kind === 'partner') return 'パートナー';
  if (x.kind === 'acquaintance') return '知り合った人';
  return ORIGIN_LABELS[x.origin] ?? '友人';
}

export function relationLabel(x) {
  if (x.state === 'estranged') return '疎遠になっている';
  if (x.state === 'ended') return '別々の道を選んだ';
  if (x.kind === 'acquaintance') return '知り合ったばかり';
  if (x.good >= 60) return '親しい';
  if (x.good >= 30) return 'ときどき会う';
  return '少し距離がある';
}

export function householdLabel(hh, childAges) {
  const base = {
    single: '独身',
    dating: '交際している人がいる',
    married: '結婚している',
    partnered: 'パートナーと暮らしている',
  }[hh.status];
  if (childAges.length === 0) return base;
  const kids = `子ども${childAges.length}人（${childAges.map((a) => `${a}歳`).join('、')}）`;
  return hh.status === 'single' ? `${kids}と暮らしている` : `${base}、${kids}`;
}

// 時間帯の重みの高い順のラベル（1以上のもの）。
export function slotsLabel(slots) {
  const names = Object.keys(SLOT_LABELS)
    .filter((n) => slots[n] >= 1)
    .sort((a, b) => slots[b] - slots[a] || Object.keys(SLOT_LABELS).indexOf(a) - Object.keys(SLOT_LABELS).indexOf(b));
  return names.map((n) => SLOT_LABELS[n]).join('・');
}

// 金額の書き方（3桁ごとの区切り）。toLocaleString は計算のソースで使わない（ARCHITECTURE D8）。
export function yen(n) {
  const s = String(Math.floor(n));
  return `${s.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}円`;
}

const WHO = Object.freeze({ old: '昔からの友人', work: '職場で知り合った友人', hobby: '趣味で知り合った友人', met: '知り合った人', start: '昔からの友人' });
const who = (a) => WHO[a.who] ?? '友人';
const BANDS = Object.freeze({ low: '低め', mid: 'ふつう', high: '高め' });
const pick = (list, i) => list[Math.min(list.length - 1, Math.max(0, i ?? 0))];


// 年月の書き方（'2020-04' → '2020年4月'）。
export const ymJa = (name) => `${Number(name.slice(0, 4))}年${Number(name.slice(5, 7))}月`;

export const REASON_LABELS = Object.freeze({
  rest: '体と暮らしを優先して',
  family: '家庭と子育てを優先して',
  life_first: '生活を優先して',
  quiet: '活動の時間が減っていたこともあり',
  done: 'やり切ったと感じて',
  other_goal: '別の目標に向かうため',
  closure: '気持ちの区切りとして',
});

const PLACE = (a) => {
  if (a.apart) return '首都圏の部屋';
  return { regional_family_home: '地元の実家', regional_city: '地方都市の部屋', metropolitan_area: '首都圏' }[a.region] ?? '今の住まい';
};
const DOING = Object.freeze({
  salary: '会社勤めを続けている', shift: 'シフトの仕事を続けている', student: '学業とアルバイトを続けている', creative: '創作の仕事を続けている',
  care: '家族のケアを中心に暮らしている', homemaker: '家のことを中心に暮らしている', parttime: 'アルバイトを続けている', none: '新しい仕事を探し始めている',
});
const AFTER = Object.freeze({
  rest: '前よりも、体を休める時間を大切にしている。', family: '家族と過ごす時間が増えた。', life_first: '暮らしのことに、ゆっくり向き合えるようになった。',
  quiet: '空いた時間は、気の向くままに過ごしている。', done: 'やり切ったという気持ちが、静かに残っている。',
  other_goal: '次の目標に向けて、少しずつ準備を始めた。', closure: '気持ちに区切りがついて、毎日が少し軽くなった。',
});
const KIND_LABELS = Object.freeze({ video: '動画', shorts: 'ショート動画', music: '曲', stream_video: '配信の動画' });
const AXIS_ACTS = Object.freeze({
  singing: '歌うことを続けている', drawing: '絵を描いている', dance: '体を動かして踊っている', gaming: 'ゲームを楽しんでいる',
  talk: '人と話すことを楽しんでいる', collaboration: '人と一緒に何かを作っている', planning: '企画を考えるのを楽しんでいる', editing: '映像を編集している',
});
const JOB_START = Object.freeze({ salary: '会社勤め', shift: 'シフト制の仕事', parttime: 'アルバイト', creative: '創作の仕事' });
// 名義の交代のきっかけ（ERA D8 の origin）。年表の行と結果の節で使う。
const PERSONA_CAUSE = Object.freeze({
  reincarnation: '別の名義で始め直すことにし、', audition: 'オーディションに合格し、', independence: '所属先を離れ、', dissolution: '所属先の解散の後、',
});
const PERSONA_CHANGED = Object.freeze({
  reincarnation: '別の名義で始め直した', audition: 'オーディションを経て新しい名義に移った', independence: '所属先を離れて新しい名義になった', dissolution: '所属先の解散の後、新しい名義になった',
});
const HIATUS_SHORT = Object.freeze({ rest: '休養のための休止', family: '家族を迎えるための休止', consider: 'これからを考えるための休止' });

function historyText(a) {
  if (a.row === 'job') {
    if (a.extraWork) return 'アルバイトを増やした。';
    if (a.cause === 'quit') return '本業を辞め、活動に専念した。';
    if (a.cause === 'reduce') return '本業の勤務を減らした。';
    if (a.cause === 'move') return `首都圏で${JOB_START[a.profile] ?? '仕事'}を始めた。`;
    return `学業を終え、${JOB_START[a.profile] ?? '仕事'}を始めた。`;
  }
  if (a.row === 'home') {
    if (a.commute) return '必要な時だけ首都圏に通い始めた。';
    if (a.apart) return '単身で首都圏に移った。';
    return a.family ? '家族で首都圏に引っ越した。' : '首都圏に引っ越した。';
  }
  if (a.row === 'household') {
    if (a.child) return '家族が増えた。';
    if (a.status === 'dating') return '交際を始めた。';
    if (a.status === 'married') return '結婚した。';
    if (a.status === 'partnered') return 'パートナーと一緒に暮らし始めた。';
    return a.separated ? '別々の道を選び、別居・離婚の手続きをした。' : '交際していた人と、別々の道を選んだ。';
  }
  if (a.row === 'hiatus') return a.start ? `${HIATUS_SHORT[a.kind] ?? '休止'}に入った。` : '活動を再開した。';
  if (a.row === 'end') return `活動を終えた（${REASON_LABELS[a.reason] ?? '気持ちの区切りとして'}）。`;
  if (a.row === 'persona') return `${PERSONA_CAUSE[a.origin] ?? ''}新しい名義${a.label ? `「${a.label}」` : ''}で活動する準備に入った。`;
  return undefined;
}

// 支援の案内カード（12.9）。相談できる相手と窓口を探すことを勧める一般的な文。実在の団体名を書かない。
export const SUPPORT_CARD = Object.freeze({
  title: 'ひとりで抱えこまないで',
  body: 'つらいときは、信頼できる人や、公的な相談窓口に話してみてください。休むことも、助けを求めることも、大切な選択です。',
});

// textKey ごとの文（キーは life. で始まる）。ない textKey は undefined を返し、核がキーをそのまま出す。
const TEXTS = Object.freeze({
  'life.label.profile': (a) => PROFILE_LABELS[a.profile],
  'life.label.region': (a) => REGION_LABELS[a.region],

  // 自動で進む出来事（LIFE D6）
  'life.job.busy': (a) => (a.profile === 'parttime'
    ? `アルバイトのシフトが増えた。しばらく忙しくなりそうだ（およそ${a.weeks}週）。`
    : `仕事の繁忙期に入った。しばらく帰りが遅くなりそうだ（およそ${a.weeks}週）。`),
  'life.job.colleague': (a) => pick(['職場の人と昼休みに話がはずんだ。', '同僚と仕事帰りに軽く食事をした。', '職場に新しく来た人に仕事を教えた。'], a.variant),
  'life.job.role': (a) => (a.up ? `担当が変わり、仕事の時間が少し増えた（週${a.hoursPerWeek}時間）。` : `担当が変わり、仕事の時間が少し減った（週${a.hoursPerWeek}時間）。`),
  'life.job.raise': (a) => `勤め先での働きが認められ、月収が${yen(a.incomeYen)}になった。`,
  'life.friend.hangout': (a) => `${who(a)}と出かけて、のんびり過ごした。`,
  'life.friend.advice': (a) => `${who(a)}の相談に乗り、遅くまで話した。`,
  'life.friend.cheer': (a) => `${who(a)}から「活動、見ているよ」と声をかけられた。`,
  'life.friend.new': (a) => (a.who === 'work' ? '職場で気の合う人ができ、友人になった。' : '趣味の集まりで気の合う人と出会い、友人になった。'),
  'life.friend.drift': (a) => `${who(a)}とは、しばらく連絡を取っていない。`,
  'life.friend.reunion': (a) => `久しぶりに${who(a)}と会い、昔の話で盛り上がった。`,
  'life.love.meet': () => '人づてに知り合った人と、話が合った。',
  'life.love.date': () => '交際している人と、休みの日を一緒に過ごした。',
  'life.family.daily': (a) => {
    if (a.withPartner && a.kids > 0) return '家族で食卓を囲み、その日のことを話した。';
    if (a.withPartner) return 'パートナーと家のことを相談しながら、夕飯を作った。';
    return '子どもと近所の公園で過ごした。';
  },
  'life.family.support': (a) => (a.onHiatus ? '休んでいる間、パートナーが家のことを引き受けてくれた。' : '忙しい週に、パートナーが家事を代わってくれた。'),
  'life.family.child_grows': (a) => (a.count > 1 ? '子どもたちが新しい学年に上がった。' : '子どもが新しい学年に上がった。'),
  'life.home.daily': (a) => pick(['休日に部屋の模様替えをした。', '近所に新しい店ができ、休みの日に行ってみた。', '生活のリズムを見直し、早めに寝るようにした。'], a.variant),
  'life.hiatus.start': () => '「しばらく活動を休みます」と告知した。',
  'life.hiatus.end': () => '活動を再開した。',
  'life.end.final': () => '活動を終えることを告知した。',
  'life.end.reborn': () => '活動を終えることを告知した。',

  // 重大選択（LIFE D7、D8、D10）
  'life.c.jobFirst': () => '学業を終えた後の仕事を決める',
  'life.c.jobFirst.situation': () => '学業の終わりが近づいている。これからの仕事を決める時期だ。',
  'life.c.jobFirst.salary': () => '会社に勤める',
  'life.c.jobFirst.shift': () => 'シフト制の仕事に就く',
  'life.c.jobFirst.parttime': () => 'アルバイトを続けて、活動に時間を使う',
  'life.c.jobFirst.done': (a) => `学業を終え、${PROFILE_LABELS[a.profile] ?? '仕事'}を始めた。`,
  'life.c.jobFulltime': () => '本業との付き合い方を考える',
  'life.c.jobFulltime.situation': () => '活動の受取が、本業の月収に近づいてきた。',
  'life.c.jobFulltime.keep': () => '今の仕事を続ける',
  'life.c.jobFulltime.reduce': () => '勤務を減らす',
  'life.c.jobFulltime.quit': () => '退職して活動に専念する',
  'life.c.jobFulltime.done': (a) => ({ keep: '本業を続けることにした。', reduce: '本業の勤務を減らすことにした。', quit: '本業を辞め、活動に専念することにした。' })[a.optionId],
  'life.c.moneyShortfall': () => '暮らしのお金を見直す',
  'life.c.moneyShortfall.situation': (a) => `ここ${a.months}か月のうち、生活費を払いきれない月が続いている。`,
  'life.c.moneyShortfall.extra_work': () => 'アルバイトを増やす',
  'life.c.moneyShortfall.less_activity': () => '活動の時間を減らす',
  'life.c.moneyShortfall.continue': () => 'このまま続ける',
  'life.c.moneyShortfall.done': (a) => ({ extra_work: 'アルバイトを増やすことにした。', less_activity: 'しばらく活動の時間を減らすことにした。', continue: '暮らしは今のまま続けることにした。' })[a.optionId],
  'life.c.loveConfess': () => '知り合った人から、気持ちを伝えられた',
  'life.c.loveConfess.situation': () => '何度か会ううちに、相手から付き合ってほしいと言われた。',
  'life.c.loveConfess.start': () => '交際を始める',
  'life.c.loveConfess.friends': () => '友人のままでいる',
  'life.c.loveConfess.done': (a) => (a.optionId === 'start' ? '交際を始めた。' : '友人として付き合っていくことにした。'),
  'life.c.loveFuture': () => 'これからの暮らしを、交際している人と話し合う',
  'life.c.loveFuture.situation': () => '付き合いが長くなり、これからの暮らしについて二人で話し合った。',
  'life.c.loveFuture.marry': () => '結婚する',
  'life.c.loveFuture.live_together': () => '一緒に暮らす（事実婚・同居）',
  'life.c.loveFuture.as_is': () => '今のままでいる',
  'life.c.loveFuture.done': (a) => ({ marry: '結婚した。', live_together: '一緒に暮らし始めた。', as_is: '今の関係のまま付き合っていくことにした。' })[a.optionId],
  'life.c.homeMove': () => '生活の拠点を首都圏に移すかを考える',
  'life.c.homeMove.situation.transfer': () => '勤め先から、首都圏の事業所への転勤を打診された。',
  'life.c.homeMove.situation.opportunity': () => '収録や共演の誘いは首都圏に多く、近くに住めば参加しやすくなる。',
  'life.c.homeMove.situation.agency': () => '所属先から、首都圏に拠点を移さないかと相談された。',
  'life.c.homeMove.situation.friend': () => '首都圏に住む友人から、こっちに来ないかと誘われた。',
  'life.c.homeMove.move': () => '上京する',
  'life.c.homeMove.move_family': () => '家族で転居する',
  'life.c.homeMove.move_alone': () => '単身で移る',
  'life.c.homeMove.commute': () => '必要な時だけ通う・短期滞在する',
  'life.c.homeMove.stay': () => '今の拠点で続ける',
  'life.c.homeMove.done': (a) => ({
    move: '首都圏に引っ越した。', move_family: '家族で首都圏に引っ越した。', move_alone: '単身で首都圏に移った。',
    commute: '今の拠点に住んだまま、必要な時だけ首都圏に通うことにした。', stay: '今の拠点で続けることにした。',
  })[a.optionId],
  'life.c.restConsider': () => '少し休むかを考える',
  'life.c.restConsider.situation': () => '疲れが抜けない日が続いている。',
  'life.c.restConsider.rest': (a) => `しばらく休む（${a.months}か月の休止）`,
  'life.c.restConsider.reduce': () => '予定を減らして続ける',
  'life.c.restConsider.continue': () => 'このまま続ける',
  'life.c.restConsider.done': (a) => ({ rest: 'しばらく休むことにした。', reduce: '予定を減らして続けることにした。', continue: '今のペースで続けることにした。' })[a.optionId],
  // 重い出来事（LIFE D15、仕様12.9）。場面・文面・手口・場所・病名を書かない。選択肢に正解の印や評価の言葉を付けない。
  'life.c.heavy.comments': () => '心ないコメントが続いている',
  'life.c.heavy.comments.situation': () => '活動に、心ないコメントが続けて届いている。どう対処するかは、自分で決めてよい。',
  'life.c.heavy.comments.hide': () => 'コメントを非表示にする',
  'life.c.heavy.comments.report': () => '窓口に報告する',
  'life.c.heavy.comments.rest': (a) => `しばらく休む（${a.months}か月、活動の時間を大きく減らす）`,
  'life.c.heavy.comments.consult': () => '信頼できる人に相談する',
  'life.c.heavy.comments.done': (a) => ({ hide: '心ないコメントを非表示にした。', report: '心ないコメントを窓口に報告した。', rest: '心ないコメントが続き、しばらく休むことにした。', consult: '心ないコメントのことを、信頼できる人に相談した。' })[a.optionId],
  'life.c.heavy.stalking': () => 'つきまといの不安がある',
  'life.c.heavy.stalking.situation': () => '身の回りで、つきまといではないかと不安になることが続いている。どう対処するかは、自分で決めてよい。',
  'life.c.heavy.stalking.consult': () => '相談する',
  'life.c.heavy.stalking.safety': () => '身の回りの対策をする',
  'life.c.heavy.stalking.pause': (a) => `活動を休止する（${a.months}か月）`,
  'life.c.heavy.stalking.done': (a) => ({ consult: 'つきまといの不安について相談した。', safety: 'つきまといの不安から、身の回りの対策をした。', pause: 'つきまといの不安から、活動を休止することにした。' })[a.optionId],
  'life.c.heavy.health': () => '体調がすぐれない',
  'life.c.heavy.health.situation': () => '体調や喉の調子がすぐれない日が続いている。どう対処するかは、自分で決めてよい。',
  'life.c.heavy.health.rest': (a) => `しばらく休む（${a.months}か月、活動の時間を大きく減らす）`,
  'life.c.heavy.health.reduce': (a) => `予定を減らす（${a.months}か月）`,
  'life.c.heavy.health.done': (a) => ({ rest: '体調がすぐれず、しばらく休むことにした。', reduce: '体調がすぐれず、予定を減らすことにした。' })[a.optionId],
  'life.c.restReturn': () => '活動に戻るかを決める',
  'life.c.restReturn.situation': (a) => (a.months > 0 ? `休止して${a.months}か月がたった。` : '休止の予定の日になった。'),
  'life.c.restReturn.back': () => '元のペースで戻る',
  'life.c.restReturn.back_slow': () => 'ペースを落として戻る',
  'life.c.restReturn.extend': (a) => `休止を延ばす（${a.months}か月）`,
  'life.c.restReturn.end': () => '活動を終える',
  'life.c.restReturn.done': (a) => ({ back: '元のペースで活動に戻った。', back_slow: 'ペースを落として活動に戻った。', extend: '休止を延ばすことにした。', end: '活動を終えることにした。' })[a.optionId],

  // 家族と関係の重大イベント（LIFE D9。妊娠・出産・別れの場面を描写しない。誰かを責めない）
  'life.family.leave': (a) => {
    if (a.role === 'partner') return 'パートナーの出産に合わせて、育児休業に入った。';
    return a.short ? '家族を迎えるため、少しの間活動を休んだ。' : '妊娠・出産のための休止と育児休業に入った。';
  },
  'life.family.leave_end': () => '家族を迎えた後の短い休みを終え、活動に戻った。',
  'life.family.arrival': () => '家族が増えた。',
  'life.rel.hint': (a) => (a.kind === 'partner' ? '最近、パートナーとの約束を何度か延ばしている。' : `最近、${who(a)}の誘いを何度か断っている。`),
  'life.rel.response': (a) => (a.kind === 'partner' ? 'パートナーと会う時間を作り、ゆっくり話した。' : `${who(a)}に連絡して、会う約束をした。`),
  'life.c.childWish': () => 'パートナーから、子どもが欲しいと言われた',
  'life.c.childWish.situation': () => 'これからの家族のことを、パートナーと話す時間を持った。',
  'life.c.childWish.leave.own': () => '活動を休止して迎える（妊娠・出産のための休止と育児休業）',
  'life.c.childWish.leave.partner': () => '活動を休止して迎える（パートナーの出産に合わせた育児休業）',
  'life.c.childWish.not_now': () => '今は望まないと伝える',
  'life.c.childWish.keep_going': () => '活動を続けながら子育てする',
  'life.c.childWish.later': () => '時期を先送りして話し合う',
  'life.c.childWish.done': (a) => ({
    leave: '子どもを迎えるため、時期が来たら活動を休むことにした。', not_now: '今は望まないことを、パートナーに伝えた。',
    keep_going: '活動を続けながら、子どもを迎えることにした。', later: '時期を先送りして、また話し合うことにした。',
  })[a.optionId],
  'life.c.familyReturn': () => '育児休業から戻るかを決める',
  'life.c.familyReturn.situation.own': () => '休止と育児休業の予定の日になった。',
  'life.c.familyReturn.situation.partner': () => '育児休業の予定の日になった。',
  'life.c.familyReturn.back': () => '元の頻度で戻る',
  'life.c.familyReturn.back_changed': () => '頻度・時間帯を変えて戻る',
  'life.c.familyReturn.extend': () => '休止を延ばす',
  'life.c.familyReturn.done': (a) => ({ back: '元の頻度で活動に戻った。', back_changed: '頻度と時間帯を変えて活動に戻った。', extend: '休止を延ばすことにした。' })[a.optionId],
  'life.c.crisis': () => '大切な人との関係を考える',
  'life.c.crisis.situation.partner': () => '活動の忙しさが続き、パートナーと過ごす時間がほとんど取れていない。',
  'life.c.crisis.situation.friend': (a) => `活動の忙しさが続き、${who(a)}と会えない日が続いている。`,
  'life.c.crisis.talk': () => '話し合い、活動の時間を見直す',
  'life.c.crisis.time_apart': () => 'しばらく時間を置く',
  'life.c.crisis.accept.partner': () => '関係の終わりを受け入れる',
  'life.c.crisis.accept.friend': () => '疎遠になることを受け入れる',
  'life.c.crisis.consult': () => '誰かに相談する',
  'life.c.crisis.done': (a) => {
    if (a.outcome === 'continue') return a.isPartner ? '話し合い、これからも一緒にいることにした。' : `${who(a)}と話し、これからも付き合っていくことにした。`;
    if (a.outcome === 'distance') return a.isPartner ? 'しばらく距離を置くことにした。' : `${who(a)}とは、しばらく疎遠になった。`;
    return a.wasMarried ? '話し合って、別々の道を選んだ。別居・離婚の手続きをした。' : '話し合って、別々の道を選んだ。';
  },

  // 活動の区切り（EV27。LIFE D10）
  'life.c.endConsider': () => 'これからの活動のことを考える',
  'life.c.endConsider.situation.family': () => '家庭と子育てのことを考える時間が増えた。これからの活動をどうするか、考える時期が来た。',
  'life.c.endConsider.situation.life_first': () => '暮らしが大きく変わった。これからの活動をどうするか、考える時期が来た。',
  'life.c.endConsider.situation.quiet': () => 'このところ、活動に使う時間が少なくなっている。',
  'life.c.endConsider.situation.done': () => '長く活動を続けてきた。ここで一つの区切りを考えてもいい頃かもしれない。',
  'life.c.endConsider.situation.other_goal': () => '活動とは別に、挑戦してみたいことが見えてきた。',
  'life.c.endConsider.situation.closure': () => 'ふと、これからの活動のことを考えた。',
  'life.c.endConsider.continue': () => '活動を続ける',
  'life.c.endConsider.back': () => '活動に戻る',
  'life.c.endConsider.think': (a) => `休止して考える（${a.months}か月）`,
  'life.c.endConsider.reborn': (a) => `別の名義で始め直す（準備${a.months}か月）`,
  'life.c.endConsider.end': () => '活動を終える',
  'life.c.endConsider.done': (a) => ({ continue: '活動を続けることにした。', think: 'しばらく休止して考えることにした。', reborn: '今の名義の活動を終え、別の名義で始め直すことにした。', end: `活動を終えることにした（${REASON_LABELS[a.reason] ?? '気持ちの区切りとして'}）。` })[a.optionId],
  'life.c.familyReturn.consider_end': () => '卒業を考える',

  // 後日談と観察終了時の描写（LIFE D11。実際の記録だけを使う）
  'life.epilogue.place': (a) => `活動を終えて数か月がたった。${PLACE(a)}で暮らしながら、${DOING[a.profile] ?? '毎日を過ごしている'}。${AFTER[a.reason] ?? ''}`,
  'life.epilogue.people': (a) => {
    let head;
    if (a.partner && a.kids > 0) head = `数年後。パートナーと${a.kids}人の子どもとの暮らしは、にぎやかに続いている。`;
    else if (a.partner) head = a.married ? '数年後。結婚したパートナーとの穏やかな暮らしが続いている。' : '数年後。パートナーとの穏やかな暮らしが続いている。';
    else if (a.dating) head = '数年後。交際している人とは、今も休みの日によく会っている。';
    else if (a.kids > 0) head = '数年後。子どもの成長を、そばで見守っている。';
    else head = '数年後。一人の時間を大切にしながら、自分のペースで暮らしている。';
    return a.friend ? `${head}${who({ who: a.friend })}とは、今もときどき会って話す。` : head;
  },
  'life.epilogue.peopleNow': (a) => {
    let head;
    if (a.partner && a.kids > 0) head = `パートナーと${a.kids}人の子どもと暮らしている。`;
    else if (a.partner) head = a.married ? '結婚したパートナーと暮らしている。' : 'パートナーと暮らしている。';
    else if (a.dating) head = '交際している人がいる。';
    else if (a.kids > 0) head = '子どもと暮らしている。';
    else head = '自分のペースで暮らしている。';
    return a.friend ? `${head}${who({ who: a.friend })}とは、ときどき会って話す。` : head;
  },
  'life.epilogue.legacy': (a) => `残した作品のなかで、いちばん多く再生されたのは${a.year}年に公開した${KIND_LABELS[a.kind] ?? '作品'}だった。`,
  'life.epilogue.values': (a) => {
    if (a.motivation === 'hobby') return `今も趣味で${AXIS_ACTS[a.axis] ?? '好きなことを続けている'}。`;
    if (a.motivation === 'expression') return '形を変えて、表現することは続けている。';
    return '活動で身につけたことを、これからの仕事に生かそうとしている。';
  },
  'life.epilogue.closing': () => 'VTuberとして過ごした日々は、今も大切な記憶として残っている。',
  'life.epilogue.now': (a) => {
    let head = '観察の終わりの時点で、VTuberとしての活動はまだ続いている。';
    if (a.status === 'hiatus') head = `観察の終わりの時点で、VTuberとしての活動は休止中だ（${HIATUS_SHORT[a.hiatusKind] ?? '休止'}）。`;
    if (a.status === 'preparing') head = '観察の終わりの時点で、新しい名義でのデビューを準備している。';
    return `${head}中の人は${PLACE(a)}で暮らしながら、${DOING[a.profile] ?? '毎日を過ごしている'}。`;
  },

  // 暮らしの年表（LIFE D12）
  'life.history': (a) => historyText(a),

  // 結果の振り返りの節（LIFE D12）
  'life.summary.ending': () => '活動の区切り',
  'life.summary.ending.final': (a) => `${ymJa(a.ym)}に活動を終えた。${REASON_LABELS[a.reason] ?? '気持ちの区切りとして'}の決断だった。観察した期間は${a.months}か月。`,
  'life.summary.ending.snapshot': (a) => `${a.observer ? '観察を終えた' : '観察の期間の終わりの'}時点で、活動は${({ hiatus: '休止中', preparing: '新しい名義の準備中' })[a.status] ?? 'まだ続いていた'}。観察した期間は${a.months}か月。`,
  'life.summary.ending.persona': (a) => `${ymJa(a.ym)}、${PERSONA_CHANGED[a.origin] ?? '新しい名義になった'}${a.label ? `（「${a.label}」）` : ''}。`,
  'life.epilogue.personas': (a) => `${a.count}つの名義で過ごした日々は、名前が変わっても、一つの続いた道だった。`,
  // 仲間（活動の記録の args.peerId・args.peer・args.peerKind。LIFE D16、CONTENT D6）。
  'life.epilogue.peer': (a) => {
    const peer = typeof a.peer === 'string' ? a.peer : '仲間';
    if (a.kind === 'clipper') return `切り抜きを作り続けてくれた${peer}のことも、ときどき思い出す。`;
    if (a.graduated) return `卒業を見送った${peer}と重ねた企画のことも、ときどき思い出す。`;
    return `${peer}と重ねた企画のことは、今もときどき思い出す。`;
  },
  'life.summary.ending.noHiatus': () => '活動を休止した期間はなかった。',
  'life.summary.label.hiatusCount': (a) => `${HIATUS_SHORT[a.kind] ?? '休止'}の回数`,
  'life.summary.label.hiatusMonths': (a) => `${HIATUS_SHORT[a.kind] ?? '休止'}の月数`,
  'life.summary.chronicle': () => '暮らしの年表',
  'life.summary.chronicle.none': () => '暮らしの大きな変化はなく、落ち着いた日々が続いた。',
  'life.summary.people': () => '人との関係',
  'life.summary.people.none': () => '繰り返し登場した人はいなかった。',
  'life.summary.person': (a) => {
    if (a.kind === 'partner') return a.state === 'ended' ? '交際・結婚していた人' : 'パートナー';
    return WHO[a.origin] ?? '友人';
  },
  'life.summary.children': () => '子ども',

  // 選択の「分かっていること」の行（12.4。確率や増加率を書かない）
  'life.fact.income': (a) => `月収 ${yen(a.yen)}`,
  'life.fact.workHours': (a) => `仕事の時間 週${a.hours}時間`,
  'life.fact.nowJob': (a) => `今の仕事: ${PROFILE_LABELS[a.profile] ?? '仕事'}（月収 ${yen(a.yen)}）`,
  'life.fact.receiptsAverage': (a) => `直近3か月の活動の受取の平均: 月${yen(a.yen)}`,
  'life.fact.cash': (a) => `今の資金: ${yen(a.yen)}`,
  'life.fact.partnerIncome': (a) => `パートナーの収入: ${BANDS[a.band] ?? 'ふつう'}`,
  'life.fact.childcare': (a) => `育児の費用: 月${yen(a.yen)}`,
  'life.fact.noChange': () => '暮らしは今のまま',
  // おまかせの理由の行（OMAKASE D4。核の理由の行の前に置く）。
  'life.omakase.shortfall': () => '生活費が足りない月が続いた',
  'life.omakase.busy': () => '活動の時間が長い週が続いている',
  'life.fact.shortfallTotal': (a) => `直近${a.months}か月に払いきれなかった生活費: 合計${yen(a.yen)}`,
  'life.fact.extraIncome': (a) => `収入が月${yen(a.yen)}増える`,
  'life.fact.workHoursAdd': (a) => `仕事の時間が週${a.hours}時間増える`,
  'life.fact.activityTimeLess': (a) => `これから${a.months}か月、活動に使う時間を減らす`,
  'life.fact.privateMatter': () => '活動では公開しない、私生活のこと',
  'life.fact.relationStart': () => '交際している人ができる',
  'life.fact.relationFriends': () => '友人として付き合っていく',
  'life.fact.oneTimeCost': (a) => `一度だけの費用: ${yen(a.yen)}`,
  'life.fact.cannotPayAll': (a) => `今の資金では${yen(a.shortYen)}足りず、足りない分は生活上の不足として記録されます`,
  'life.fact.livingCostAfter': (a) => `生活費は月${yen(a.yen)}になる`,
  'life.fact.moveJob.transfer': (a) => `仕事: 今の勤め先のまま転勤する（月収 ${yen(a.yen)}）`,
  'life.fact.moveJob.same': () => '仕事: 今の仕事を続ける',
  'life.fact.moveJob.new_job': (a) => `仕事: 首都圏で同じ種類の仕事に就く（月収 ${yen(a.yen)}、週${a.hours}時間）`,
  'life.fact.rentChange': (a) => (a.yen > 0 ? `家賃が月${yen(a.yen)}増える` : '家賃は変わらない'),
  'life.fact.rentAdd': (a) => `首都圏の住まいの家賃 月${yen(a.yen)}が加わる`,
  'life.fact.tripCost': (a) => `月1往復の交通費 ${yen(a.yen)}`,
  'life.fact.tripHours': (a) => `移動に月${a.hours}時間かかる`,
  'life.fact.moveWeeks': (a) => `引越しの後${a.weeks}週間は、活動に使える時間が減る`,
  'life.fact.familyMoves': () => '一緒に暮らす家族の仕事や生活の場も変わる',
  'life.fact.livingApart': () => '家族とは離れて暮らす',
  'life.fact.friendsFar': () => '地元の友人と会いにくくなる',
  'life.fact.friendsKept': () => '地元の友人との関係は今のまま',
  'life.fact.nowHome': (a) => `今の住まい: ${REGION_LABELS[a.region] ?? '地方'}`,
  'life.fact.worksStayPublished': () => '公開済みの作品は、休んでいる間も見られる',
  'life.fact.heavyNoEffect': () => 'どの対処を選んでも、登録者や再生は変わらない',
  'life.fact.activityTimeMuchLess': (a) => `これから${a.months}か月、活動に使う時間を大きく減らす`,
  'life.fact.commentsHidden': () => 'コメントが目に入らなくなる。活動の予定は変わらない',
  'life.fact.reported': () => 'プラットフォームの窓口に知らせる。活動の予定は変わらない',
  'life.fact.consulted': () => '身近な人や相談窓口に話す。活動の予定は変わらない',
  'life.fact.safetyMeasures': () => '住まいや外出のときの備えを見直す。活動の予定は変わらない',
  'life.fact.hiatusMonths': (a) => `${a.months}か月、活動を休止する`,
  'life.fact.hiatusAnnounced': () => '休止は理由を言わずに告知する',
  'life.fact.backNormal': () => 'これまでのペースで活動する',
  'life.fact.endActivity': () => '活動を終え、後日談に進む',
  'life.fact.rebornEnd': () => '今の名義の活動を終える（告知は「活動を終えます」だけ）',
  'life.fact.rebornPrep': (a) => `新しい名義でデビューする準備をする（${a.months}か月）`,
  'life.fact.rebornKeep': () => '技術・年齢・暮らし・資金はそのまま',
  'life.fact.rebornChannel': () => '新しいチャンネルで始め、登録者は引き継がない',
  'life.fact.rebornPrivate': () => '前の名義とのつながりは公表しない',
  'life.fact.leave.own': (a) => `妊娠・出産のための休止と育児休業: ${a.from}〜${a.to}か月の見込み`,
  'life.fact.leave.partner': (a) => `パートナーの出産に合わせた育児休業: ${a.from}〜${a.to}か月の見込み（0か月なら休まない）`,
  'life.fact.childcareAdd': (a) => `育児の費用: 子1人あたり月${yen(a.yen)}（世帯で分担）`,
  'life.fact.timingUnknown': () => '子を授かる時期は決まっていない',
  'life.fact.kidsNow': (a) => (a.count > 0 ? `今の子ども: ${a.count}人` : '今は子どもはいない'),
  'life.fact.talkTogether': () => '気持ちをパートナーと話し合う',
  'life.fact.activityTimeRange': (a) => `活動に使う時間を${Math.round((1 - a.to) * 10)}〜${Math.round((1 - a.from) * 10)}割減らす`,
  'life.fact.nightSlots': () => '活動の時間帯を夜・早朝に寄せる',
  'life.fact.talkAgain': (a) => `${a.from}〜${a.to}年後に、もう一度話し合う`,
  'life.fact.hiatusMonthsRange': (a) => `休止を${a.from}〜${a.to}か月延ばす`,
  'life.fact.recentActivityHours': (a) => `直近8週の活動の時間: 週平均${a.hours}時間`,
  'life.fact.recentPrivateHours': (a) => `直近8週の私生活の時間: 週平均${a.hours}時間`,
  'life.fact.timeApart': () => 'しばらく距離を置き、あとで考える',
  'life.fact.relationEndsPartner': () => '交際・結婚している関係を終える',
  'life.fact.relationEndsFriend': () => '友人と疎遠になる',
  'life.fact.consultSomeone': () => '信頼できる人や相談窓口に話す',
  'life.fact.considerEndNextMonth': () => '休止のまま、翌月に活動を続けるかどうかを考える',
  'life.fact.activityMonths': (a) => `活動した期間: ${a.months}か月`,
});

// 文面に使わない言葉（LIFE D5）。試験で全部の文を検査する。
export const BANNED_WORDS = Object.freeze(['正解', '減点', '評価', '成功率', '夫', '妻', '彼氏', '彼女', '旦那', '嫁', '父親', '母親', 'ママ', 'パパ', 'せいで', '悪い', '陣痛', '分娩', 'つわり', '病院', '産声']);

export const TEXT_KEYS = Object.freeze(Object.keys(TEXTS));

export function render(textKey, args = {}) {
  const fn = TEXTS[textKey];
  return fn ? fn(args) : undefined;
}
