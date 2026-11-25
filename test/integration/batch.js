// 通しの一括測定（核の統合。ARCHITECTURE D12）。合否には使わない測定の記録。
// node --test は test/ の下の js を全部読むので、環境変数 VTL_BATCH=1 のときだけ試験を登録する。
//   VTL_BATCH=1 node --test --test-reporter=spec test/integration/batch.js   （VTL_BATCH_N 周、既定 100）

import test from 'node:test';
import { sizeAt } from '../../src/era/common.js';
import { majorChoices, runLife } from './support.js';

function quantiles(values) {
  const v = values.slice().sort((x, y) => x - y);
  const at = (p) => v[Math.min(v.length - 1, Math.floor(p * (v.length - 1) + 0.5))];
  return { min: v[0], p50: at(0.5), p90: at(0.9), max: v[v.length - 1] };
}

if (process.env.VTL_BATCH === '1') {
  test('核の統合: 実際の領域の人生の時間・保存の大きさ・一周の重大選択の数（answerKeyed）', (t) => {
    const n = Number(process.env.VTL_BATCH_N ?? 100);
    const rows = [];
    for (let seed = 1; seed <= n; seed += 1) {
      const life = runLife(seed, 'keyed');
      const s = life.game.state;
      rows.push({
        ms: life.runMs,
        saveMs: life.saveMs,
        mb: life.saveBytes / 1e6,
        choices: majorChoices(s),
        format: s.setup.runSetup.persona.format,
        end: s.run.end.reason,
      });
    }
    const fmt = (q, d = 0) => `min ${q.min.toFixed(d)} / p50 ${q.p50.toFixed(d)} / p90 ${q.p90.toFixed(d)} / max ${q.max.toFixed(d)}`;
    t.diagnostic(`lives ${n}`);
    t.diagnostic(`run ms: ${fmt(quantiles(rows.map((r) => r.ms)))}`);
    t.diagnostic(`save ms: ${fmt(quantiles(rows.map((r) => r.saveMs)))}`);
    t.diagnostic(`save MB: ${fmt(quantiles(rows.map((r) => r.mb)), 2)}`);
    const choices = rows.map((r) => r.choices);
    t.diagnostic(`major choices per life: mean ${(choices.reduce((a, b) => a + b, 0) / n).toFixed(2)}, ${fmt(quantiles(choices))}`);
    const byFormat = {};
    for (const r of rows) (byFormat[r.format] ??= []).push(r.choices);
    for (const [format, list] of Object.entries(byFormat)) t.diagnostic(`  ${format}: ${list.length} lives, mean ${(list.reduce((a, b) => a + b, 0) / list.length).toFixed(2)}`);
    const ends = {};
    for (const r of rows) ends[r.end] = (ends[r.end] ?? 0) + 1;
    t.diagnostic(`ends: ${JSON.stringify(ends)}`);
  });

  // 年代の測定（ERA D16 の (3)）: 重大選択の選択ごとの数、所属の出来事の重大選択の数、名義の交代、開始年ごとの所属・モデル・形式。
  test('年代: 選択ごとの重大選択の数、名義の交代、開始年ごとの所属・3D・形式の分布（answerKeyed）', (t) => {
    const n = Number(process.env.VTL_BATCH_N ?? 100);
    const byChoice = {};
    const origins = {};
    const byYear = {};
    let eraChoices = 0;
    for (let seed = 1; seed <= n; seed += 1) {
      const s = runLife(seed, 'keyed').game.state;
      for (const d of s.decisions) {
        if (d.status !== 'answered') continue;
        (byChoice[d.choiceId] ??= { count: 0, lives: new Set() }).count += 1;
        byChoice[d.choiceId].lives.add(seed);
        if (d.choiceId.startsWith('era.')) eraChoices += 1;
      }
      for (const p of s.personas.slice(1)) origins[p.origin] = (origins[p.origin] ?? 0) + 1;
      const w = s.setup.world;
      const aff = w.initial.affiliation;
      const agency = aff ? w.agencies.find((a) => a.id === aff.agencyId) : null;
      const size = agency ? sizeAt(agency, s.setup.person.startDate) : null;
      const y = (byYear[w.startYear] ??= { lives: 0, affiliation: {}, model: {}, format: {} });
      y.lives += 1;
      const key = size ? `${size}/${aff.contract}` : 'individual';
      y.affiliation[key] = (y.affiliation[key] ?? 0) + 1;
      y.model[w.avatar.mode] = (y.model[w.avatar.mode] ?? 0) + 1;
      const format = s.setup.runSetup.persona.format;
      y.format[format] = (y.format[format] ?? 0) + 1;
    }
    const per = (x) => (x / n).toFixed(2);
    t.diagnostic(`lives ${n}; major choices by choice id (per life, lives where it came at least once):`);
    for (const [id, v] of Object.entries(byChoice).sort((a, b) => b[1].count - a[1].count)) {
      t.diagnostic(`  ${id}: ${per(v.count)} (${v.lives.size} lives)`);
    }
    t.diagnostic(`era choices per life: ${per(eraChoices)}`);
    t.diagnostic(`persona changes: ${JSON.stringify(origins)}`);
    for (const [year, y] of Object.entries(byYear).sort()) {
      t.diagnostic(`  ${year} (${y.lives}): affiliation ${JSON.stringify(y.affiliation)} model ${JSON.stringify(y.model)} format ${JSON.stringify(y.format)}`);
    }
  });
}

// 夢と関連企画・録音の音声作品の測定（DREAM D17、D18、AT70）。夢のない人生（QS1）と、同じ seed で夢を選んで始めた人生を
// 同じ回答の決まり（answerKeyed）で動かし、夢の有無・配信の有無・主な形式ごとの重大選択の数と一周の時間、選択ごとの数
// （企画の提案と重い出来事は分けて）、企画と記録、音声作品の人生を出す。
import { runDreamLife } from './support.js';

const DREAM_IDS = ['D01.solo', 'D02.appear', 'D03.unit', 'D04.solo', 'D05', 'D06', 'D07', 'D08', 'D09', 'D10', 'D11', 'D13'];

if (process.env.VTL_BATCH === '1') {
  test('夢: 夢の有無・配信の有無・主な形式ごとの重大選択の数と一周の時間、選択ごとの数、企画と音声作品（answerKeyed）', (t) => {
    const n = Number(process.env.VTL_BATCH_N ?? 100);
    const lives = [];
    for (let seed = 1; seed <= n; seed += 1) {
      for (const dream of [null, DREAM_IDS[(seed - 1) % DREAM_IDS.length]]) {
        const life = runDreamLife(seed, 'keyed', dream);
        const s = life.game.state;
        const persona = s.personas[s.personas.length - 1];
        lives.push({
          seed, dream, ms: life.runMs, s,
          choices: s.decisions.filter((d) => d.status === 'answered'),
          streamed: s.areas.activity.streams.count > 0,
          format: s.setup.runSetup.persona.format,
          audio: s.personas.some((p) => p.format === 'audio' || p.history.some((h) => h.field === 'format' && h.to === 'audio')),
          finalFormat: persona.format,
        });
      }
    }
    const mean = (list, f) => (list.length ? list.reduce((x, l) => x + f(l), 0) / list.length : 0);
    const line = (label, list) => `${label}: ${list.length} lives, major choices ${mean(list, (l) => l.choices.length).toFixed(2)}, run ms ${mean(list, (l) => l.ms).toFixed(0)}`;
    const plain = lives.filter((l) => !l.dream);
    const dreamy = lives.filter((l) => l.dream);
    t.diagnostic(`lives ${n} without a dream and ${n} with a dream (same seeds)`);
    t.diagnostic(line('no dream', plain));
    t.diagnostic(line('with dream', dreamy));
    for (const [label, f] of [['streamed', (l) => l.streamed], ['never streamed', (l) => !l.streamed]]) {
      t.diagnostic(line(`  ${label} / no dream`, plain.filter(f)));
      t.diagnostic(line(`  ${label} / with dream`, dreamy.filter(f)));
    }
    for (const format of [...new Set(lives.map((l) => l.format))].sort()) {
      t.diagnostic(line(`  start ${format} / no dream`, plain.filter((l) => l.format === format)));
      t.diagnostic(line(`  start ${format} / with dream`, dreamy.filter((l) => l.format === format)));
    }
    t.diagnostic(line('  moved to audio (both)', lives.filter((l) => l.audio)));
    // 選択ごとの数（1人生あたり）。企画の提案（dream.*）と重い出来事（life.heavy.*）は分けて出す。
    const byId = (list) => {
      const out = {};
      for (const l of list) for (const d of l.choices) out[d.choiceId] = (out[d.choiceId] ?? 0) + 1;
      return out;
    };
    const a = byId(plain);
    const b = byId(dreamy);
    const ids = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    const per = (m, id, list) => ((m[id] ?? 0) / list.length).toFixed(2);
    const group = (title, test) => {
      const list = ids.filter(test);
      t.diagnostic(`${title} (per life: no dream / with dream):`);
      for (const id of list) t.diagnostic(`  ${id}: ${per(a, id, plain)} / ${per(b, id, dreamy)}`);
      const sum = (m, L) => (list.reduce((x, id) => x + (m[id] ?? 0), 0) / L.length).toFixed(2);
      t.diagnostic(`  total: ${sum(a, plain)} / ${sum(b, dreamy)}`);
    };
    group('project offers', (id) => id.startsWith('dream.'));
    group('heavy events', (id) => id.startsWith('life.heavy.'));
    group('other major choices', (id) => !id.startsWith('dream.') && !id.startsWith('life.heavy.'));
    // 企画の結末と記録（1人生あたり）、音声作品の人生。
    const projects = {};
    let perf = 0;
    let credits = 0;
    let games = 0;
    let reached = 0;
    for (const l of lives) {
      const d = l.s.areas.dream;
      for (const p of d.projects) {
        const key = `${p.kind}${p.guest ? '(guest)' : ''}:${p.status}`;
        projects[key] = (projects[key] ?? 0) + 1;
      }
      perf += d.performances.length;
      credits += d.credits.length;
      games += d.games.length;
      if (l.dream && d.dreams.some((m) => m.status === 'ACHIEVED')) reached += 1;
    }
    const L = lives.length;
    t.diagnostic(`projects per life: ${Object.entries(projects).sort().map(([k, v]) => `${k} ${(v / L).toFixed(3)}`).join(', ')}`);
    t.diagnostic(`records per life: performances ${(perf / L).toFixed(3)}, credits ${(credits / L).toFixed(3)}, games ${(games / L).toFixed(3)}`);
    t.diagnostic(`lives with a dream that reached it: ${reached} of ${dreamy.length}`);
    const audio = lives.filter((l) => l.audio);
    const sold = audio.map((l) => l.s.areas.activity.works.filter((w) => w.sale).reduce((x, w) => x + w.sale.sold, 0));
    t.diagnostic(`audio lives: ${audio.length} of ${L}; paid audio sold per audio life ${audio.length ? (sold.reduce((x, y) => x + y, 0) / audio.length).toFixed(0) : '—'}`);
  });
}

// 内容の拡張の測定（CONTENT D2、D7、D11 と作業4）: 重大選択の選択ごとの数（重い出来事と企画の話は分けて、それを除いた平均も）、
// 足した出来事の数（仲間・活動の機会・重い出来事の記録）と発言の数、後日談で終わる人生での仲間のカードの割合、一周の時間と保存の大きさ。
// 後日談で終わる人生は少ないので、同じ seed で「活動の区切りで終える」を選ぶ人生も動かして数える。
import { answerKeyed } from '../helpers/game.js';
import { runSetup, setupFor } from './support.js';

const CONTENT_KEYS = Object.freeze([
  'activity.peer.dohki', 'activity.peer.relay', 'activity.peer.collab', 'activity.peer.contest', 'activity.peer.clip', 'activity.peer.graduate',
  'activity.costume', 'activity.anniversary', 'activity.birthday', 'activity.selfIntro', 'activity.motifProject', 'activity.fanArt', 'activity.endurance', 'activity.advice',
]);

function peerCardOf(s) {
  const byPeer = {};
  for (const e of s.events) if (e.area === 'activity' && e.args && typeof e.args.peerId === 'string') byPeer[e.args.peerId] = (byPeer[e.args.peerId] ?? 0) + 1;
  return { top: Math.max(0, ...Object.values(byPeer)), shown: s.epilogue.cards.some((c) => c.id === 'e7') };
}

if (process.env.VTL_BATCH === '1') {
  test('内容の拡張: 選択ごとの重大選択（重い出来事を分けて）、足した出来事の数、後日談の仲間のカード、一周の時間と保存の大きさ（answerKeyed）', (t) => {
    const n = Number(process.env.VTL_BATCH_N ?? 100);
    const byId = {};
    const events = {};
    let lines = 0;
    let vEvents = 0;
    const ms = [];
    const mb = [];
    const ends = {};
    const cards = { keyed: { afterword: 0, qualifying: 0, shown: 0 }, endWhenAsked: { afterword: 0, qualifying: 0, shown: 0 } };
    const tally = (bucket, s) => {
      if (s.epilogue.kind !== 'afterword') return;
      const c = peerCardOf(s);
      bucket.afterword += 1;
      if (c.top >= 2) bucket.qualifying += 1;
      if (c.shown) bucket.shown += 1;
    };
    for (let seed = 1; seed <= n; seed += 1) {
      const life = runLife(seed, 'keyed');
      const s = life.game.state;
      ms.push(life.runMs);
      mb.push(life.saveBytes / 1e6);
      ends[s.run.end.reason] = (ends[s.run.end.reason] ?? 0) + 1;
      for (const d of s.decisions) if (d.status === 'answered') byId[d.choiceId] = (byId[d.choiceId] ?? 0) + 1;
      for (const e of s.events) {
        if (CONTENT_KEYS.includes(e.textKey) || String(e.textKey).startsWith('life.heavy.')) events[e.textKey] = (events[e.textKey] ?? 0) + 1;
        if (e.track === 'v') vEvents += 1;
        if (e.lineNo !== null && e.lineNo !== undefined) lines += 1;
      }
      tally(cards.keyed, s);
      const keyed = answerKeyed(seed);
      const ending = runSetup(setupFor(seed), (p) => (p.choiceId === 'life.end.consider' && p.instance.options.some((o) => o.id === 'end') ? 'end' : keyed(p)));
      tally(cards.endWhenAsked, ending.state);
    }
    const per = (x) => (x / n).toFixed(2);
    const fmt = (q, d = 0) => `min ${q.min.toFixed(d)} / p50 ${q.p50.toFixed(d)} / p90 ${q.p90.toFixed(d)} / max ${q.max.toFixed(d)}`;
    const ids = Object.keys(byId).sort();
    const group = (title, test) => {
      const list = ids.filter(test);
      t.diagnostic(`${title} (per life):`);
      for (const id of list) t.diagnostic(`  ${id}: ${per(byId[id])}`);
      const total = list.reduce((x, id) => x + byId[id], 0);
      t.diagnostic(`  total: ${per(total)}`);
      return total;
    };
    t.diagnostic(`lives ${n}; ends ${JSON.stringify(ends)}`);
    const heavy = group('heavy events', (id) => id.startsWith('life.heavy.'));
    const offers = group('project offers', (id) => id.startsWith('dream.'));
    const other = group('other major choices', (id) => !id.startsWith('life.heavy.') && !id.startsWith('dream.'));
    t.diagnostic(`major choices per life: all ${per(heavy + offers + other)}, without heavy events ${per(offers + other)}, other only ${per(other)}`);
    t.diagnostic('content records per life:');
    for (const key of Object.keys(events).sort()) t.diagnostic(`  ${key}: ${per(events[key])}`);
    t.diagnostic(`V events per life ${per(vEvents)}, lines per life ${per(lines)}`);
    for (const [label, c] of Object.entries(cards)) {
      t.diagnostic(`peer card (${label}): afterword lives ${c.afterword}, with a peer of 2+ records ${c.qualifying}, with the card ${c.shown}${c.afterword ? ` (${((100 * c.shown) / c.afterword).toFixed(0)}% of afterword lives)` : ''}`);
    }
    t.diagnostic(`run ms: ${fmt(quantiles(ms))}`);
    t.diagnostic(`save MB: ${fmt(quantiles(mb), 2)}`);
  });
}

// おまかせの測定（OMAKASE D9）: 同じ seed の並びと回答の決まり（answerKeyed。止まった選択だけに使う）で、おまかせを切った人生と、
// 開始の直後（最初の advance の前）に入れた人生を動かし、一周で止まった回数（平均・10%点・中央・90%点）、選択の id ごとの
// 止まった数とおまかせで決めた数（1人生あたり）を、重い出来事を分けて出す。
import { runOmakaseLife } from './support.js';

const HEAVY_IDS = Object.freeze(['life.heavy.comments', 'life.heavy.stalking', 'life.heavy.health', 'expression.topic.heavy']);

function spread(values) {
  const v = values.slice().sort((x, y) => x - y);
  const at = (p) => v[Math.min(v.length - 1, Math.floor(p * (v.length - 1) + 0.5))];
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  return `mean ${mean.toFixed(2)} / p10 ${at(0.1)} / p50 ${at(0.5)} / p90 ${at(0.9)} (min ${v[0]}, max ${v[v.length - 1]})`;
}

if (process.env.VTL_BATCH === '1') {
  test('おまかせ: 一周で止まった回数（切ったとき・開始の直後に入れたとき）と、選択ごとの止まった数とおまかせで決めた数（answerKeyed）', (t) => {
    const n = Number(process.env.VTL_BATCH_N ?? 100);
    for (const on of [false, true]) {
      const all = [];
      const heavy = [];
      const other = [];
      const byChoice = {};
      let undecided = 0;
      for (let seed = 1; seed <= n; seed += 1) {
        const { game, stops } = runOmakaseLife(seed, { on });
        all.push(stops.length);
        const h = stops.filter((s) => HEAVY_IDS.includes(s.choiceId)).length;
        heavy.push(h);
        other.push(stops.length - h);
        undecided += stops.filter((s) => s.undecided).length;
        for (const s of stops) (byChoice[s.choiceId] ??= { stopped: 0, decided: 0 }).stopped += 1;
        for (const d of game.state.decisions) {
          if (d.status === 'answered' && d.by === 'omakase') (byChoice[d.choiceId] ??= { stopped: 0, decided: 0 }).decided += 1;
        }
      }
      const per = (x) => (x / n).toFixed(2);
      t.diagnostic(`omakase ${on ? 'on from the start' : 'off'}: lives ${n}`);
      t.diagnostic(`  stops per life: ${spread(all)}`);
      t.diagnostic(`  heavy events: ${spread(heavy)}; others: ${spread(other)}; undecided stops ${per(undecided)} per life`);
      const rows = Object.entries(byChoice).sort((a, b) => (b[1].stopped + b[1].decided) - (a[1].stopped + a[1].decided));
      for (const [id, v] of rows) t.diagnostic(`  ${id}${HEAVY_IDS.includes(id) ? ' (heavy)' : ''}: stopped ${per(v.stopped)}, decided by omakase ${per(v.decided)}`);
    }
  });
}

// 公開表現の測定（EXPRESSION D15）: 同じ seed の並びで、QS1（自然体）の人生と、見せたいキャラをランダム変更で引いた人生を、
// おまかせを切ったまま・開始の直後に入れて動かす（止まった選択は answerKeyed、見直しは reviewKeyed で答える）。
// 一周で止まった回数（話題化の重い局面・生活の重い出来事・そのほか）、選択ごとの止まった数、見直しの欄の使われ方、
// 表現の出来事の種類ごとの数、演出と自然な反応の割合、呼び名と反応の数、1人生の時間と保存の大きさを出す。
import { runExpressionLife } from './support.js';

const EXPRESSION_KINDS = Object.freeze(['slip', 'competitive', 'favorite', 'care', 'pon', 'backstage', 'peers', 'gap']);

if (process.env.VTL_BATCH === '1') {
  test('公開表現: 自然体と引いた見せ方の人生の、止まった回数・見直し・表現の出来事・呼び名と反応・時間と保存の大きさ（おまかせ切・入）', (t) => {
    const n = Number(process.env.VTL_BATCH_N ?? 100);
    const per = (x) => (x / n).toFixed(2);
    const fmt = (q, d = 0) => `min ${q.min.toFixed(d)} / p50 ${q.p50.toFixed(d)} / p90 ${q.p90.toFixed(d)} / max ${q.max.toFixed(d)}`;
    for (const drawn of [false, true]) {
      for (const on of [false, true]) {
        const stops = [];
        const topic = [];
        const lifeHeavy = [];
        const byChoice = {};
        const review = { offered: 0, suggested: 0, sent: {} };
        const kinds = {};
        const origin = { staged: 0, spontaneous: 0 };
        let nicknames = 0;
        let reactions = 0;
        let reacted = 0;
        let takes = 0;
        let natural = 0;
        const ms = [];
        const mb = [];
        for (let seed = 1; seed <= n; seed += 1) {
          const life = runExpressionLife(seed, { drawn, on });
          const s = life.game.state;
          if (s.setup.runSetup.personaStyle.primary === 'natural') natural += 1;
          stops.push(life.stops.length);
          topic.push(life.stops.filter((id) => id === 'expression.topic.heavy').length);
          lifeHeavy.push(life.stops.filter((id) => id.startsWith('life.heavy.')).length);
          for (const id of life.stops) byChoice[id] = (byChoice[id] ?? 0) + 1;
          review.offered += life.review.offered;
          review.suggested += life.review.suggested;
          for (const [m, c] of Object.entries(life.review.sent)) review.sent[m] = (review.sent[m] ?? 0) + c;
          const pub = [];
          for (const e of s.events) {
            if (e.area !== 'expression') continue;
            const kind = e.textKey.slice('expression.'.length);
            kinds[kind] = (kinds[kind] ?? 0) + 1;
            if (EXPRESSION_KINDS.includes(kind) && e.args.origin) origin[e.args.origin] += 1;
            if (kind === 'nickname') nicknames += 1;
            if (kind === 'take') takes += 1;
            if (e.visibility === 'public') pub.push(e.id);
          }
          for (let i = 0; i < pub.length; i += 50) {
            const view = life.game.view('expression.reactions', { ids: pub.slice(i, i + 50) });
            for (const r of Object.values(view)) {
              reacted += 1;
              reactions += r.shown.length;
            }
          }
          ms.push(life.runMs);
          mb.push(life.saveBytes / 1e6);
        }
        const mean = (v) => (v.reduce((a, b) => a + b, 0) / v.length).toFixed(2);
        t.diagnostic(`${drawn ? 'drawn styles' : 'QS1 natural'}, omakase ${on ? 'on from the start' : 'off'}: lives ${n} (natural ${natural})`);
        t.diagnostic(`  stops per life: all ${mean(stops)}, heavy topic ${mean(topic)}, life heavy ${mean(lifeHeavy)}, others ${mean(stops.map((x, i) => x - topic[i] - lifeHeavy[i]))}`);
        const rows = Object.entries(byChoice).sort((a, b) => b[1] - a[1]);
        t.diagnostic(`  by choice: ${rows.map(([id, c]) => `${id} ${per(c)}`).join(', ')}`);
        t.diagnostic(`  review field: offered ${per(review.offered)}, suggested ${per(review.suggested)}, sent ${JSON.stringify(Object.fromEntries(Object.entries(review.sent).map(([m, c]) => [m, per(c)])))}`);
        t.diagnostic(`  expression records per life: ${Object.entries(kinds).sort().map(([k, c]) => `${k} ${per(c)}`).join(', ')}`);
        const sum = origin.staged + origin.spontaneous;
        t.diagnostic(`  staged ${per(origin.staged)}, spontaneous ${per(origin.spontaneous)} (${sum ? ((100 * origin.staged) / sum).toFixed(0) : 0}% staged); nicknames ${per(nicknames)}; private retakes ${per(takes)}`);
        t.diagnostic(`  reactions: ${per(reactions)} per life over ${per(reacted)} public records (${reacted ? (reactions / reacted).toFixed(2) : 0} each)`);
        t.diagnostic(`  run ms: ${fmt(quantiles(ms))}; save MB: ${fmt(quantiles(mb), 2)}`);
      }
    }
  });
}
