// 場面から表現を作る（EXPRESSION D5、D6、D8、D12）。段階7（境界の出来事、番号50）で、前回より後の
// 公開の活動の記録（領域 activity、track v）と、確定した週で通常の配信の分数が0より大きい週を場面にする。
// 生活・夢の記録と、公開でない活動の記録は場面にしない。乱数の鍵は記録の id でなく、場面の textKey・日・対象の id。

import {
  AREA, currentStyle, monthNo, personaById, personaOfChannel, personaOfRecord, sliceOf,
} from './common.js';
import { KIND_TAGS, applyRecord, nicknameDue } from './impression.js';
import { anyChance, candidatesFor, experienceAxes } from './kinds.js';
import { ensureEntries } from './state.js';
import { gapOf, isNatural, naturalFamily, styleName } from './styles.js';

const TOPIC_REPAIRED_ID = `${AREA}.topic.repaired`;

// textKey ごとの場面の形。surprise は scene.surprise の名前（素の言い回しの驚き。null なら起こらない）。
const SCENES = Object.freeze({
  'activity.buzz': { type: 'buzz', surprise: 'buzz', gapScene: true },
  'activity.rediscovery': { type: 'rediscovery', surprise: 'rediscovery', gapScene: true },
  'activity.peer.clip': { type: 'clip', surprise: 'clip', gapScene: true },
  'activity.milestone.subscribers': { type: 'milestone', surprise: 'milestone' },
  'activity.milestone.views': { type: 'milestone', surprise: 'milestone' },
  'activity.stream.trial': { type: 'trial', surprise: 'trial', live: true },
  'activity.stream.special': { type: 'special', surprise: 'special', live: true },
  'activity.endurance': { type: 'endurance', surprise: 'endurance', live: true },
  'activity.peer.collab': { type: 'collab', surprise: null, peerScene: true },
  'activity.peer.relay': { type: 'relay', surprise: null, peerScene: true },
  'activity.peer.contest': { type: 'contest', surprise: null, peerScene: true, competitive: true },
  'activity.advice': { type: 'advice', surprise: null, peerScene: true },
  'activity.release': { type: 'release', surprise: null, work: true },
  'activity.anniversary': { type: 'anniversary', surprise: null },
});

// 同じ仲間との公開の記録の数（その記録まで）。
function peerRecords(state, peerId, uptoIndex) {
  let n = 0;
  for (let i = 0; i <= uptoIndex; i += 1) {
    const e = state.events[i];
    if (e.area === 'activity' && e.visibility === 'public' && e.args && e.args.peerId === peerId) n += 1;
  }
  return n;
}

function sceneDefOf(e) {
  if (e.area !== 'activity' || e.track !== 'v' || e.visibility !== 'public') return null;
  const a = e.args ?? {};
  if (e.textKey === 'activity.debut') return a.kind === 'stream' ? { type: 'debut', surprise: 'debut', live: true } : { type: 'release', surprise: null, work: true };
  if (e.textKey === 'activity.stream.trial' && !a.done) return null;
  return SCENES[e.textKey] ?? null;
}

// 場面になる公開の活動の記録か（月末の練習の判定にも使う）。キャラ設定から決まる記録（誕生日・ファンアートなど）は場面にしない。
export function isSceneRecord(e) {
  return sceneDefOf(e) !== null;
}

function sceneOfRecord(ctx, e, index) {
  const def = sceneDefOf(e);
  const a = e.args ?? {};
  if (!def) return null;
  const P = ctx.params;
  const scene = {
    ...def,
    textKey: e.textKey,
    // 乱数の鍵の対象: 記録の対象の id、なければ仲間の id、なければ場面の textKey（空の鍵は使えない）。
    targetId: e.targetIds[0] ?? a.peerId ?? 'none',
    recordTargets: [...e.targetIds],
    personaId: personaOfRecord(ctx.state, e),
    args: a,
    competitive: !!def.competitive,
    theme: null,
    produced: false,
    familiar: false,
  };
  if (def.work) {
    scene.theme = a.theme ?? null;
    scene.competitive = P.scene.competitiveThemes.includes(a.theme);
    scene.produced = P.scene.producedKinds.includes(a.kind);
    scene.work = { kind: a.kind ?? null, themeLabel: a.themeLabel ?? null };
  }
  if (def.peerScene && a.peerId) {
    scene.familiar = ['collab', 'relay'].includes(def.type) && peerRecords(ctx.state, a.peerId, index) >= P.scene.peerFamiliarRecords;
    scene.peer = a.peer ?? null;
    // 親しい相手との場面は素の言い回しも起こりやすい（34.7）。
    if (peerRecords(ctx.state, a.peerId, index) >= P.scene.peerFamiliarRecords) scene.surprise = 'collab';
  }
  if (def.type === 'milestone') {
    const X = P.nickname.extraordinary;
    scene.big = e.textKey === 'activity.milestone.subscribers' ? a.count >= X.subscribers : a.views >= X.views;
  }
  return scene;
}

// 記録して、その記録（核が凍結した行）を返す。
export function record(ctx, textKey, args, { visibility = 'public', line = visibility === 'public', targetIds = [], track = 'v' } = {}) {
  const id = ctx.events.record({ category: 'daily', track, visibility, textKey, args, targetIds, date: ctx.date, line });
  const evs = ctx.state.events;
  for (let i = evs.length - 1; i >= 0; i -= 1) if (evs[i].id === id) return evs[i];
  throw new RangeError(`record ${id} is missing`);
}

// 公開の記録を名義の印象に足し、呼び名が定着したら EV64 を記録する（D8）。
function addToImpression(ctx, entry, personaId, e, tag) {
  applyRecord(entry.impression, e, ctx.params);
  if (!tag || !nicknameDue(entry.impression, tag, ctx.params)) return;
  const words = ctx.params.nickname.words.filter((w) => w.tag === tag);
  const w = words[ctx.rng.weighted(words.map(() => 1), 'nickname', personaId, tag)];
  const n = record(ctx, `${AREA}.nickname`, { personaId, tag, word: w.value, wordId: w.id });
  applyRecord(entry.impression, n, ctx.params);
}

// 大きな節目（登録者・作品の再生）は呼び名「規格外」の根拠（D8）。
function extraordinary(ctx, entry, personaId, scene) {
  const imp = entry.impression;
  if (imp.nicknames.length >= ctx.params.nickname.max || imp.nicknames.some((x) => x.tag === 'extraordinary')) return;
  const w = ctx.params.nickname.words.find((x) => x.tag === 'extraordinary');
  const n = record(ctx, `${AREA}.nickname`, { personaId, tag: 'extraordinary', word: w.value, wordId: w.id, source: { textKey: scene.textKey, targetId: scene.targetId } }, { targetIds: scene.recordTargets });
  applyRecord(imp, n, ctx.params);
}

// EV67: 活動の周年に、最初の見せ方と最初の呼び名を、その日までの事実として振り返る（D12）。
function lookback(ctx, entry, personaId, scene) {
  const years = scene.args.years;
  if (!ctx.params.lookback.years.includes(years)) return;
  if (!ctx.rng.chance(ctx.params.lookback.chance, 'lookback', personaId, years)) return;
  const first = entry.styles[0];
  const nick = entry.impression.nicknames[0] ?? null;
  const e = record(ctx, `${AREA}.lookback`, {
    personaId, years, firstStyle: styleName(first, ctx.params), firstNatural: isNatural(first), firstNickname: nick ? nick.word : null,
    family: familyFor(ctx, currentStyle(entry)), variant: 0, kind: 'lookback',
  }, { targetIds: scene.recordTargets });
  applyRecord(entry.impression, e, ctx.params);
}

function familyFor(ctx, style) {
  if (isNatural(style)) return naturalFamily(ctx.state.setup.person.coreDisposition, ctx.params);
  return ctx.params.styles.find((r) => r.id === style.primary).family;
}

// 撮り直し（31.3）: 収録した作品の公開のとき、制作者側の非公開の記録だけを作る。発言・反応・印象にしない。
function take(ctx, entry, personaId, scene, look) {
  if (!scene.produced) return;
  const mo = monthNo(ctx.date);
  if (entry.takeMonth !== null && mo - entry.takeMonth < ctx.params.take.cooldownMonths) return;
  const p = ctx.params.scene.base.take * (1 - look.disposition.caution + look.L) / 2;
  if (!ctx.rng.chance(Math.min(1, p), 'take', scene.textKey, ctx.date, scene.targetId)) return;
  entry.takeMonth = mo;
  record(ctx, `${AREA}.take`, { personaId, work: scene.work }, { visibility: 'private', line: false, track: 'life', targetIds: scene.recordTargets });
}

function handleScene(ctx, x, scene) {
  const P = ctx.params;
  const pid = scene.personaId;
  const entry = pid ? x.personas[pid] : null;
  if (!entry) return;
  // 再発見（古い作品がまた見られ始める）は1人生に数百あるので、名義ごとに暦月の最初の1件だけを場面にする。
  if (scene.type === 'rediscovery') {
    const mo = monthNo(ctx.date);
    if (entry.rediscoveryMonth === mo) return;
    entry.rediscoveryMonth = mo;
  }
  if (scene.type === 'anniversary') {
    lookback(ctx, entry, pid, scene);
    return;
  }
  if (scene.big) extraordinary(ctx, entry, pid, scene);
  const style = currentStyle(entry);
  const disposition = ctx.state.setup.person.coreDisposition;
  const gap = gapOf(style, disposition, P);
  const look = {
    style, disposition, gap, L: gap * (1 - entry.s), tagCount: Object.keys(entry.impression.tags).length,
    axes: experienceAxes(ctx.state.setup),
  };
  take(ctx, entry, pid, scene, look);
  // 1つの名義で暦月ごとに公開の表現は maxPerMonth 件まで、同じ種類は kindCooldownMonths か月あける。
  const mo = monthNo(ctx.date);
  if (entry.monthKey !== mo) {
    entry.monthKey = mo;
    entry.monthCount = 0;
  }
  if (entry.monthCount >= P.scene.maxPerMonth) return;
  const cands = candidatesFor(scene, look, P).filter((c) => entry.kinds[c.kind] === undefined || mo - entry.kinds[c.kind] >= P.scene.kindCooldownMonths);
  if (cands.length === 0) return;
  if (!ctx.rng.chance(Math.min(1, anyChance(cands)), 'scene', scene.textKey, ctx.date, scene.targetId)) return;
  const c = cands[ctx.rng.weighted(cands.map((k) => k.p), 'sceneKind', scene.textKey, ctx.date, scene.targetId)];
  const args = {
    kind: c.kind,
    origin: c.origin,
    relation: c.relation,
    facet: c.facet,
    element: c.element,
    family: c.family ?? familyFor(ctx, style),
    variant: ctx.rng.uniform('variant', scene.textKey, ctx.date, scene.targetId) < 0.5 ? 0 : 1,
    personaId: pid,
    scene: scene.type,
    source: { textKey: scene.textKey, targetId: scene.targetId },
  };
  if (scene.work) args.work = scene.work;
  if (scene.peer) args.peer = scene.peer;
  if (c.kind === 'slip') {
    const ns = ctx.state.setup.person.naturalSpeech;
    args.form = scene.live && ctx.rng.chance(P.scene.firstPersonShare, 'slipForm', scene.textKey, ctx.date, scene.targetId) ? 'firstPerson' : 'aizuchi';
    args.natural = { firstPerson: ns.firstPerson, acknowledgement: ns.acknowledgement };
  }
  let tag = KIND_TAGS[c.kind] ?? null;
  if (c.kind === 'gap') {
    // EV63: 既にある札のうち、根拠の多い札を1つ強める。
    const top = Object.entries(entry.impression.tags).sort((a, b) => (b[1].n - a[1].n) || (a[0] < b[0] ? -1 : 1))[0];
    tag = top[0];
    args.tag = tag;
  }
  entry.kinds[c.kind] = mo;
  entry.monthCount += 1;
  const e = record(ctx, `${AREA}.${c.kind}`, args, { targetIds: scene.recordTargets });
  addToImpression(ctx, entry, pid, e, tag);
}

// 記録の id（ev000123）の次の位置。記録は追加だけなので、id の番号から位置が分かる。
function indexAfter(evs, lastId) {
  if (lastId === null) return 0;
  const n = Number(lastId.replace(/^\D+/, ''));
  if (Number.isSafeInteger(n) && evs[n - 1] && evs[n - 1].id === lastId) return n;
  for (let i = evs.length - 1; i >= 0; i -= 1) if (evs[i].id === lastId) return i + 1;
  throw new RangeError(`record ${lastId} is missing`);
}

// 後継の名義が見直しなしでデビューしたら、引き継いだ見せ方を記録する（D10）。
function announceSuccessors(ctx, x) {
  for (const p of ctx.state.personas) {
    const entry = x.personas[p.id];
    if (!entry || !entry.announce || p.status === 'preparing' || p.debutDay === null || p.debutDay > ctx.date) continue;
    entry.announce = false;
    const style = currentStyle(entry);
    record(ctx, `${AREA}.style.successor`, { personaId: p.id, style: styleName(style, ctx.params), natural: isNatural(style) }, { line: false });
  }
}

export function scanScenes(ctx) {
  const x = sliceOf(ctx.state);
  ensureEntries(ctx, x);
  announceSuccessors(ctx, x);
  const evs = ctx.state.events;
  const end = evs.length;
  const scenes = [];
  // 前回に扱った最後の記録の次から読む（位置でなく id で覚える。ほかの記録の数で状態が変わらないように）。
  for (let i = indexAfter(evs, x.scan.lastId); i < end; i += 1) {
    const e = evs[i];
    // 重い局面の後の「受け取り方が落ち着いた」（予定の出来事）は、説明を選んだとき札「誠実」の根拠になる（D11）。
    if (e.area === AREA && e.textKey === TOPIC_REPAIRED_ID && e.visibility === 'public') {
      const entry = x.personas[e.args.personaId];
      if (entry) applyRecord(entry.impression, e, ctx.params);
      x.scan.lastId = e.id;
      continue;
    }
    const s = sceneOfRecord(ctx, e, i);
    if (s) {
      scenes.push(s);
      x.scan.lastId = e.id;
    }
  }
  const weeks = ctx.state.weeks;
  for (let i = x.scan.weeks; i < weeks.length; i += 1) {
    const w = weeks[i];
    if (!(w.regularStreamMinutes > 0)) continue;
    const pid = personaOfChannel(ctx.state, w.channelId);
    if (!pid || !personaById(ctx.state, pid)) continue;
    scenes.push({
      type: 'week', surprise: 'week', live: true, textKey: 'week', targetId: `${w.channelId}w${w.weekIndex}`, recordTargets: [w.channelId], personaId: pid, args: {},
      competitive: false, theme: null, produced: false, familiar: false,
    });
  }
  x.scan.weeks = weeks.length;
  for (const s of scenes) handleScene(ctx, x, s);
}
