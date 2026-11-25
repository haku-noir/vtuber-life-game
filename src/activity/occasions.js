// 活動の機会の出来事（CONTENT D4、ACTIVITY D20）。衣装、活動周年、設定上の誕生日、自己紹介企画、設定にちなむ企画、
// ファンアート、耐久配信、お悩み相談の企画。既存の計算（特別配信、任意の支出、疲労）を使い、登録者・再生・同接に固定の加算をしない。
// 記録はそれぞれ自分の textKey で、特別配信の計算を使う出来事も activity.stream.special（登録者の節目）の文を使わない。
// 代表の発言（line: true）は、名義の最初の1回など代表の記録だけに付ける（CONTENT D4 の表）。

import { addMonths, daysInMonth, fromDay, toDay } from '../core/calendar.js';
import { clamp, slice } from './common.js';
import { ownCost } from './era.js';
import { CREATOR, peerArgs, peersOf, touchPeer } from './peers.js';

function persona(ctx) {
  return ctx.persona.get(slice(ctx).personaId);
}

function active(ctx) {
  const a = slice(ctx);
  return a.channelId !== null && persona(ctx).status === 'active' && ctx.channel.get(a.channelId).closedDate === null;
}

// 名義のキャラ設定（最初の名義は開始設定の runSetup、後継の名義は名義の器の settings。PERSON の声と同じ決まり）。
function characterProfileOf(ctx) {
  const p = persona(ctx);
  if (p.settings && p.settings.characterProfile) return p.settings.characterProfile;
  const rs = ctx.state.setup.runSetup;
  return rs && rs.characterProfile ? rs.characterProfile : null;
}

// キャラ設定から決まる値（人物が解いて渡す `characterFacts`: 設定上の誕生日 'MM-DD' とファンアートのタグ。PERSON D8）。
// 活動は人物の調整値（候補の中身）を読まない。最初の名義は開始設定、後継の名義は名義の器の settings から読む。
function characterFactsOf(ctx) {
  const p = persona(ctx);
  if (p.settings && p.settings.characterProfile) return p.settings.characterFacts ?? null;
  const rs = ctx.state.setup.runSetup;
  return rs && rs.characterFacts ? rs.characterFacts : null;
}

function fanArtTag(ctx) {
  const f = characterFactsOf(ctx);
  return f && typeof f.fanArtTag === 'string' && f.fanArtTag.length > 0 ? f.fanArtTag : null;
}

// day 以前でいちばん近い設定上の誕生日の日番号（誕生日がない名義は null。2月29日はうるう年でない年は2月の末日）。
function lastBirthday(ctx, day) {
  const f = characterFactsOf(ctx);
  if (!f || typeof f.birthday !== 'string') return null;
  const [mm, dd] = f.birthday.split('-').map(Number);
  const on = (y) => toDay(y, mm, Math.min(dd, daysInMonth(y, mm)));
  const { y } = fromDay(day);
  return on(y) <= day ? on(y) : on(y - 1);
}

const base = { version: 1, track: 'v', visibility: 'public' };

// 新衣装（EV09 の軽い更新）: デビューか前の衣装から costume.afterMonths 以上。費用は所属の支援を引いた額を任意の支出で払い、
// 払えなければ起こさない。生配信をする人は次の定期の配信をお披露目の特別配信にする（計算だけ。記録はこの出来事）。
const costume = {
  ...base,
  id: 'activity.costume',
  textKey: 'activity.costume',
  category: 'milestone',
  trigger: 'monthly',
  weight: (ctx) => ctx.params.costume.monthly,
  eligible: (ctx) => {
    if (!active(ctx)) return false;
    const since = slice(ctx).occasions.lastCostumeDay ?? persona(ctx).debutDay;
    return ctx.date >= addMonths(since, ctx.params.costume.afterMonths);
  },
  apply: (ctx) => {
    const a = slice(ctx);
    const w = ctx.world.at(ctx.date, a.personaId);
    const costYen = ownCost(ctx.params.costume.costYen, w.persona.support.costShare);
    if (costYen > 0 && !ctx.ledger.spendOptional({ txId: ctx.ledger.txId('costume', a.personaId, String(ctx.date)), kind: 'activityCost', category: 'costume', amountYen: costYen })) return false;
    const first = !a.occasions.costumeDone;
    a.occasions.costumeDone = true;
    a.occasions.lastCostumeDay = ctx.date;
    const live = persona(ctx).liveMode === 'regular';
    if (live) a.streams.occasionSpecial += 1;
    return { args: { first, live, costYen }, targetIds: [a.channelId], line: first };
  },
};

// 活動周年（EV76）: 名義のデビューから anniversary.months の各月数を過ぎた最初の境界。名義ごとに各1回。
// 振り返りは記録の事実（作品の数、その時の登録者）だけで、昔の設定を書き換えない（EV67）。
function nextAnniversary(ctx) {
  const a = slice(ctx);
  const debutDay = persona(ctx).debutDay;
  for (const m of ctx.params.anniversary.months) {
    if (a.occasions.anniversaries.includes(m)) continue;
    return ctx.date >= addMonths(debutDay, m) ? m : null;
  }
  return null;
}

const anniversary = {
  ...base,
  id: 'activity.anniversary',
  textKey: 'activity.anniversary',
  category: 'milestone',
  trigger: 'boundary',
  eligible: (ctx) => {
    const a = slice(ctx);
    return a.channelId !== null && ['active', 'hiatus'].includes(persona(ctx).status) && nextAnniversary(ctx) !== null;
  },
  apply: (ctx) => {
    const a = slice(ctx);
    const months = nextAnniversary(ctx);
    a.occasions.anniversaries.push(months);
    const works = a.works.filter((w) => w.ch === a.channelId).length;
    return { args: { months, years: months / 12, works, subscribers: a.audience.subscribers }, targetIds: [a.channelId], line: true };
  },
};

// 設定上の誕生日（EV74）: 毎年、誕生日の後の最初の暦の境界（週の始まり・月の始まり。誕生日から7日以内）に、名義が
// 活動中なら記録する。キャラ設定は能力・人気・収支を変えない（仕様34.4、34.12、AT105）ので、誕生日の日を予定に入れて
// 期間を分けることも、特別配信の計算もしない。生配信をする人は記念の配信、しない人は記念の投稿の記録（文だけ）。
// 発言は名義の最初の誕生日だけ（2回目からは同じ言い回しの繰り返しになる）。
const birthday = {
  ...base,
  id: 'activity.birthday',
  textKey: 'activity.birthday',
  category: 'milestone',
  trigger: 'boundary',
  eligible: (ctx) => {
    if (!active(ctx)) return false;
    const day = lastBirthday(ctx, ctx.date);
    return day !== null && ctx.date - day < 7 && day >= persona(ctx).debutDay && slice(ctx).occasions.lastBirthdayDay !== day;
  },
  apply: (ctx) => {
    const a = slice(ctx);
    const day = lastBirthday(ctx, ctx.date);
    a.occasions.lastBirthdayDay = day;
    const first = !a.occasions.birthdayDone;
    a.occasions.birthdayDone = true;
    const live = persona(ctx).liveMode === 'regular';
    // 記録の日は誕生日の後の境界なので、文には誕生日の月日を添える。
    const { m, d } = fromDay(day);
    return { args: { first, live, month: m, day: d }, targetIds: [a.channelId], line: first };
  },
};

// 自己紹介企画（EV68）: デビューから occasions.selfIntroMonths か月以内に、名義ごとに1回。答える中身は発言（声）が、
// 決めている項目だけで作る（決めていない項目は答えない）。
const selfIntro = {
  ...base,
  id: 'activity.selfIntro',
  textKey: 'activity.selfIntro',
  category: 'daily',
  trigger: 'monthly',
  weight: (ctx) => ctx.params.occasions.selfIntro,
  eligible: (ctx) => active(ctx) && !slice(ctx).occasions.selfIntroDone && ctx.date < addMonths(persona(ctx).debutDay, ctx.params.occasions.selfIntroMonths),
  apply: (ctx) => {
    slice(ctx).occasions.selfIntroDone = true;
    return { args: {}, line: true };
  },
};

// 設定にちなむ企画（EV70）: 種族の設定がある名義。仲間がいれば同じ系統の仲間とのリレーとして、リレー企画（EV71）と
// 同じ peers.relay.gain だけ親しさを足す（OMAKASE D8）。
const motifProject = {
  ...base,
  id: 'activity.motifProject',
  textKey: 'activity.motifProject',
  category: 'daily',
  trigger: 'monthly',
  weight: (ctx) => ctx.params.occasions.motifProject,
  eligible: (ctx) => {
    const cp = characterProfileOf(ctx);
    return active(ctx) && cp !== null && typeof cp.species === 'string';
  },
  apply: (ctx) => {
    const list = peersOf(slice(ctx)).filter((p) => p.kind === CREATOR && p.state === 'active');
    if (list.length === 0) return { args: {} };
    const p = list[Math.floor(ctx.rng.uniform('motifPeer', ctx.date) * list.length)];
    touchPeer(ctx, p, ctx.params.peers.relay.gain);
    return { args: peerArgs(p) };
  },
};

// ファンアート（EV92）: ファンアートのタグがあり、登録者 occasions.fanArtMinSubscribers 人以上。紹介するかは活動との
// 距離感の方針から自動で決める（occasions.fanArtIntroduce の距離感なら紹介する。休止中は起こらない）。発言は名義の最初の1回だけ。
// 抽選と予定の日はタグの有無によらず同じにし、タグがなければ記録しない（予定の日で期間が分かれるので、タグの有無で
// 期間の分け方を変えない。仕様34.4、AT105）。
const fanArt = {
  ...base,
  id: 'activity.fanArt',
  textKey: 'activity.fanArt',
  category: 'daily',
  trigger: 'monthly',
  weight: (ctx) => ctx.params.occasions.fanArt,
  eligible: (ctx) => active(ctx) && slice(ctx).audience.subscribers >= ctx.params.occasions.fanArtMinSubscribers,
  apply: (ctx) => {
    if (fanArtTag(ctx) === null) return false;
    const a = slice(ctx);
    const first = !a.occasions.fanArtDone;
    a.occasions.fanArtDone = true;
    const introduced = ctx.params.occasions.fanArtIntroduce.includes(a.policy.distance);
    return { args: { introduced, first }, line: first };
  },
};

// 耐久配信（EV81）: 定期的に配信する人で、疲れが少なく（疲労が上限の endurance.maxFatigueShare 以下）、
// 前の月に活動に使えた時間が endurance.minMonthHours 以上のときだけ。次の定期の配信を特別配信にし、疲労を足す。
// 睡眠を削る達成を称賛しない（文と発言）。
const endurance = {
  ...base,
  id: 'activity.endurance',
  textKey: 'activity.endurance',
  category: 'daily',
  trigger: 'monthly',
  weight: (ctx) => ctx.params.occasions.endurance,
  eligible: (ctx) => {
    if (!active(ctx) || persona(ctx).liveMode !== 'regular') return false;
    const a = slice(ctx);
    const E = ctx.params.endurance;
    return a.fatigue <= ctx.params.time.fatigueLimit * E.maxFatigueShare && (a.month.prevHoursUsed ?? 0) >= E.minMonthHours;
  },
  apply: (ctx) => {
    const a = slice(ctx);
    a.fatigue = clamp(a.fatigue + ctx.params.endurance.fatigue, 0, ctx.params.time.fatigueLimit);
    a.streams.occasionSpecial += 1;
    const first = !a.occasions.enduranceDone;
    a.occasions.enduranceDone = true;
    return { args: { first }, line: first };
  },
};

// お悩み相談の企画（EV83）: 相談の中身と助言の文を作らない。発言を付けない。
const advice = {
  ...base,
  id: 'activity.advice',
  textKey: 'activity.advice',
  category: 'daily',
  trigger: 'monthly',
  weight: (ctx) => ctx.params.occasions.advice,
  eligible: (ctx) => active(ctx) && ['stream', 'video', 'mixed'].includes(persona(ctx).format),
  apply: () => ({ args: {} }),
};

export const OCCASION_EVENTS = Object.freeze([costume, anniversary, birthday, selfIntro, motifProject, fanArt, endurance, advice]);

// 名義ごとの機会の状態（名義が替わったら作り直す。ERA D8）。
export function initOccasions() {
  return {
    dohkiChecked: false,
    collabNext: null,
    lastCostumeDay: null,
    costumeDone: false,
    anniversaries: [],
    lastBirthdayDay: null,
    birthdayDone: false,
    selfIntroDone: false,
    fanArtDone: false,
    enduranceDone: false,
  };
}
