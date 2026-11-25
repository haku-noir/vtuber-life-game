// 代表コメントの文面（ACTIVITY D7）。総数は計算で決まり、ここでは表示用の乱数で架空の短文を選ぶだけ。
// 入力は活動の公開の事実（公開物の種類・題材・状況、配信の種類・同接の段階）だけ。生活の状態と出来事は読まない（AT39、AT145）。
// 文面に、交際・結婚・子供・別れ・住所・上京・勤務先・本名などを指す語を入れない（試験が照合する）。
// 公開物の名義の声（CHARACTER D2、D4）があれば、ファンネーム・推しマーク・種族・視聴者からの呼び方を使う「声の候補」を
// 表示する数のうち comments.voiceMax 件まで、表示用の乱数で comments.voiceShare の割合で混ぜる。総数は変えない。
// 名義にその日より前に定着した呼び名（公開表現の記録 expression.nickname。EXPRESSION D9）があれば、呼び名を使う
// 常連の候補を comments.impressionMax 件まで、comments.impressionShare の割合で混ぜる（話題・再発見中の作品には混ぜない）。

const STREAM = Object.freeze({
  quiet: ['こんばんは', '作業しながら聞いてます', '声が落ち着く', 'のんびりした時間で好き', 'またあとで来ます'],
  small: ['こんばんは', '今日も来ました', '作業しながら聞いてます', '声が落ち着く', 'その話もっと聞きたい', 'いい時間だった', 'おつかれさま'],
  mid: ['こんばんは！', '今の判断よかった', 'それはずるいｗ', 'ナイス！', 'わかる', '話がおもしろい', 'おつかれさま', '次も見に来ます'],
  large: ['8888', '神回では', 'コメント流れるの早い', '今の最高だった', 'みんな同じこと言ってて笑う', '初見です、楽しい', 'ナイス！！'],
  huge: ['流れが速すぎて読めない', 'すごい人数', 'ここにいられてうれしい', '8888888', '歴史的な瞬間', '同時に見てる人の多さにびっくり'],
  debut: ['初配信おめでとう！', 'デビューおめでとう', 'これから楽しみ', '声が聞けてうれしい', '最初から見られてよかった'],
  trial: ['配信もするんだ！', '動画から来ました、配信も楽しい', '生で話してるの新鮮', 'また配信してほしい', '声がいつもの動画のまま'],
  milestone: ['記念配信おめでとう！', '節目おめでとう', 'ここまで見てきてよかった', 'これからも応援してる', 'おめでとう！'],
});

const RELEASE = Object.freeze({
  new: ['続きが楽しみ', '最後まで見ちゃった', 'サムネで気になって来ました', '今回もよかった', '{theme}好き'],
  video: ['編集のテンポが気持ちいい', 'BGMの選び方が好き', '{theme}の回、待ってた', 'テロップが見やすい', '構成がうまい'],
  shorts: ['ループして見てしまう', '短いのに笑った', 'この長さちょうどいい', '{theme}のやつ好き'],
  music: ['歌声がやさしい', 'サビがいい', '高音がきれい', '何回もリピートしてる', '{theme}、選曲がいい'],
  stream_video: ['配信も見に行きます', 'まとめありがたい', '{theme}おもしろかった', 'この企画また見たい'],
  short_video: ['短くて見やすい', 'さくっと笑った', 'この長さちょうどいい', '{theme}のやつ好き'],
  asmr: ['耳がしあわせ', '寝る前に聞いてます', '音がきれいで落ち着く', '{theme}たすかる', 'イヤホンで聞くと最高'],
  voice_product: ['買いました', '本編よかった', '{theme}、また聞きたい'],
  voice_trial: ['試聴だけでもいい声', '本編も聞いてみたい', '{theme}の続きが気になる', 'ほかの作品も聞きたい'],
  music_original: ['オリジナル曲うれしい', 'サビが頭から離れない', '歌詞が好き', 'この曲で知りました', 'ずっとリピートしてる'],
  buzz: ['おすすめに出てきて来ました', '伸びてるの見てうれしい', 'ここから来た人多そう', 'これはバズるのわかる', '初見です、ほかの作品も見ます'],
  rediscovery: ['昔の作品から来ました', '今見てもおもしろい', '掘り出し物を見つけた気分', 'なぜか今また見てる', 'もっと伸びてほしい'],
  old: ['たまに見返しに来る', 'これが原点', '久しぶりに見た', 'ずっと好きな作品'],
});

// 声の候補（CHARACTER D4）。種族の反応は P-16 の反映例の範囲の短い文で、人間（SP01）と自由入力の種族にはない。
// 中の人の性別・年齢・本名・居住地・前世を推測する語を入れない（AT107、AT110）。
export const SPECIES_REACTIONS = Object.freeze({
  SP02: '耳かわいい', SP03: '耳がとがってるの好き', SP04: '今日も悪い顔してる', SP05: '今日も癒やされた', SP06: '夜の時間にありがたい',
  SP07: 'しっぽ見たい', SP08: '今日も魔法みたいだった', SP09: '起動おつかれさまです', SP10: '化かされた気分', SP11: 'いつのまにかいた',
  SP12: 'もふもふしたい', SP13: '空気が澄んでる', SP14: 'ありがたい時間', SP15: '交信成功', SP16: '今日もかっちりしてる',
});
const VOICE = Object.freeze({
  fanName: ['{fanName}です！', '{fanName}、来ました'],
  mark: ['{mark}{mark}', '{mark}'],
  // 作品は新作（release）と旧作・再発見中（old）で分ける（旧作に「新作」と書かない）。
  viewerCall: { stream: '{viewerCall}、こんばんは', release: '{viewerCall}の新作だ', old: '{viewerCall}の作品、今見てもいい' },
});

// 呼び名を使う常連の候補（EXPRESSION D9）。呼び名は視聴者が受け取った語で、口癖・キャラ設定とは別（AT109）。
// 作品は新作（release）と旧作（old）で分ける（旧作に「新作」と書かない）。
const IMPRESSION = Object.freeze({
  stream: ['{word}きた', '今日も{word}だった', 'さすが{word}'],
  release: ['今回も{word}だった', 'さすが{word}', '{word}の新作うれしい'],
  old: ['さすが{word}', 'やっぱり{word}だ'],
});

// 呼び名の候補の文（呼び名がなければ空）。nicknames はその名義でその日より前に定着した呼び名の並び。
// target は stream・release（新作）・old（旧作）。
export function impressionCandidates(nicknames, target) {
  const out = [];
  for (const word of nicknames ?? []) for (const t of IMPRESSION[target]) out.push(t.replaceAll('{word}', word));
  return [...new Set(out)];
}

// 声の候補の文（声がなければ空）。
export function voiceCandidates(voice, target) {
  if (!voice) return [];
  const out = [];
  if (voice.fanName) for (const t of VOICE.fanName) out.push(t.replaceAll('{fanName}', voice.fanName));
  if (voice.mark) for (const t of VOICE.mark) out.push(t.replaceAll('{mark}', voice.mark));
  if (typeof voice.speciesId === 'string' && SPECIES_REACTIONS[voice.speciesId]) out.push(SPECIES_REACTIONS[voice.speciesId]);
  if (voice.viewerCall) out.push(VOICE.viewerCall[target].replaceAll('{viewerCall}', voice.viewerCall));
  return [...new Set(out)];
}

// 同接の段階（comments.concurrencyBuckets: [1, 5, 50, 500]）。
function streamBucket(params, concurrent) {
  const [b1, b2, b3, b4] = params.comments.concurrencyBuckets;
  if (concurrent < b1) return 'quiet';
  if (concurrent < b2) return 'small';
  if (concurrent < b3) return 'mid';
  if (concurrent < b4) return 'large';
  return 'huge';
}

// 候補から n 件を、表示用の乱数の順で選ぶ（同じキーなら同じ文）。
function pick(displayRng, pool, n, keys) {
  return pool
    .map((text, i) => [displayRng.uniform('comment', ...keys, i), i, text])
    .sort((x, y) => (x[0] - y[0]) || (x[1] - y[1]))
    .slice(0, n)
    .map((x) => x[2]);
}

// 表示する n 件のうち、声の候補から出す件数（0〜voiceMax）。出すかどうかは表示用の乱数で決める。
function voiceCount(params, displayRng, voicePool, n, keys) {
  const c = params.comments;
  if (n === 0 || voicePool.length === 0 || !(displayRng.uniform('voiceComment', ...keys) < c.voiceShare)) return 0;
  return Math.min(c.voiceMax, voicePool.length, n);
}

// 表示する n 件のうち、呼び名の候補から出す件数（0〜impressionMax）。
function impressionCount(params, displayRng, pool, n, keys) {
  const c = params.comments;
  if (n === 0 || pool.length === 0 || !(displayRng.uniform('impressionComment', ...keys) < c.impressionShare)) return 0;
  return Math.min(c.impressionMax, pool.length, n);
}

// 声の候補と呼び名の候補を、ふだんの候補の並びの中の、表示用の乱数で決めた位置に入れる。
function mix(params, displayRng, pool, voice, target, n, keys, nicknames = [], nickTarget = target) {
  const voicePool = voiceCandidates(voice, target).filter((t) => !pool.includes(t));
  const k = voiceCount(params, displayRng, voicePool, n, keys);
  const nickPool = impressionCandidates(nicknames, nickTarget).filter((t) => !pool.includes(t) && !voicePool.includes(t));
  const k2 = impressionCount(params, displayRng, nickPool, n - k, keys);
  const shown = pick(displayRng, pool, n - k - k2, keys);
  const extra = pick(displayRng, voicePool, k, [...keys, 'voice']);
  for (const [j, text] of extra.entries()) {
    const at = Math.floor(displayRng.uniform('voiceAt', ...keys, j) * (shown.length + 1));
    shown.splice(at, 0, text);
  }
  const nick = pick(displayRng, nickPool, k2, [...keys, 'impression']);
  for (const [j, text] of nick.entries()) {
    const at = Math.floor(displayRng.uniform('impressionAt', ...keys, j) * (shown.length + 1));
    shown.splice(at, 0, text);
  }
  return shown;
}

export function streamComments({ params, displayRng }, session, key, voice = null, nicknames = []) {
  const total = session.chat;
  const n = Math.min(total, params.comments.maxShown.stream);
  const special = ['debut', 'trial', 'milestone'].includes(session.kind) ? STREAM[session.kind] : [];
  const pool = [...new Set([...special, ...STREAM[streamBucket(params, session.average)]])];
  const shown = n > 0 ? mix(params, displayRng, pool, voice, 'stream', n, ['stream', session.day, key], nicknames) : [];
  return { label: '配信コメント', total, shown, more: total - shown.length };
}

// 作品の状況: 話題になっている、見つけ直されている、新作、旧作。
export function releaseSituation(params, work, day) {
  if (work.buzz && work.buzz.eventId !== null && day - work.buzz.start <= 2 * params.buzz.decayDays) return 'buzz';
  if (work.rd.start !== null) return 'rediscovery';
  if (day - work.pub < params.discovery.decayDays) return 'new';
  return 'old';
}

export function releaseComments({ params, displayRng }, work, themeText, day, voice = null, nicknames = []) {
  const total = Math.floor(work.vx * params.audience.commentRate);
  const n = Math.min(total, params.comments.maxShown.release);
  const situation = releaseSituation(params, work, day);
  const base = situation === 'new' ? [...RELEASE.new, ...RELEASE[work.kind]] : situation === 'old' ? [...RELEASE.old, ...RELEASE[work.kind]] : RELEASE[situation];
  const pool = base.map((t) => t.replace('{theme}', themeText));
  // 話題・再発見中の作品は初めて見る人が多いので、呼び名の候補を混ぜない。
  const nick = situation === 'buzz' || situation === 'rediscovery' ? [] : nicknames;
  // 旧作と再発見中の作品は、声と呼び名の候補を旧作の形にする。
  const form = situation === 'old' || situation === 'rediscovery' ? 'old' : 'release';
  const shown = n > 0 ? mix(params, displayRng, pool, voice, form, n, ['release', work.id, situation], nick, form) : [];
  return { label: '作品コメント', total, shown, more: total - shown.length };
}

// 試験用: 文面の候補の全文（声の候補の型と種族の反応を含む）。
export function allTemplates() {
  return [...Object.values(STREAM).flat(), ...Object.values(RELEASE).flat(), ...VOICE.fanName, ...VOICE.mark,
    ...Object.values(VOICE.viewerCall), ...Object.values(SPECIES_REACTIONS), ...Object.values(IMPRESSION).flat()];
}
