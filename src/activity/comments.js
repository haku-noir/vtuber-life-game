// 代表コメントの文面（ACTIVITY D7）。総数は計算で決まり、ここでは表示用の乱数で架空の短文を選ぶだけ。
// 入力は活動の公開の事実（公開物の種類・題材・状況、配信の種類・同接の段階）だけ。生活の状態と出来事は読まない（AT39、AT145）。
// 文面に、交際・結婚・子供・別れ・住所・上京・勤務先・本名などを指す語を入れない（試験が照合する）。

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
  buzz: ['おすすめに出てきて来ました', '伸びてるの見てうれしい', 'ここから来た人多そう', 'これはバズるのわかる', '初見です、ほかの作品も見ます'],
  rediscovery: ['昔の作品から来ました', '今見てもおもしろい', '掘り出し物を見つけた気分', 'なぜか今また見てる', 'もっと伸びてほしい'],
  old: ['たまに見返しに来る', 'これが原点', '久しぶりに見た', 'ずっと好きな作品'],
});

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

export function streamComments({ params, displayRng }, session, key) {
  const total = session.chat;
  const n = Math.min(total, params.comments.maxShown.stream);
  const special = ['debut', 'trial', 'milestone'].includes(session.kind) ? STREAM[session.kind] : [];
  const pool = [...special, ...STREAM[streamBucket(params, session.average)]];
  const shown = n > 0 ? pick(displayRng, [...new Set(pool)], n, ['stream', session.day, key]) : [];
  return { label: '配信コメント', total, shown, more: total - shown.length };
}

// 作品の状況: 話題になっている、見つけ直されている、新作、旧作。
export function releaseSituation(params, work, day) {
  if (work.buzz && work.buzz.eventId !== null && day - work.buzz.start <= 2 * params.buzz.decayDays) return 'buzz';
  if (work.rd.start !== null) return 'rediscovery';
  if (day - work.pub < params.discovery.decayDays) return 'new';
  return 'old';
}

export function releaseComments({ params, displayRng }, work, themeText, day) {
  const total = Math.floor(work.vx * params.audience.commentRate);
  const n = Math.min(total, params.comments.maxShown.release);
  const situation = releaseSituation(params, work, day);
  const base = situation === 'new' ? [...RELEASE.new, ...RELEASE[work.kind]] : situation === 'old' ? [...RELEASE.old, ...RELEASE[work.kind]] : RELEASE[situation];
  const pool = base.map((t) => t.replace('{theme}', themeText));
  const shown = n > 0 ? pick(displayRng, pool, n, ['release', work.id, situation]) : [];
  return { label: '作品コメント', total, shown, more: total - shown.length };
}

// 試験用: 文面の候補の全文。
export function allTemplates() {
  return [...Object.values(STREAM).flat(), ...Object.values(RELEASE).flat()];
}
