// 公開された出来事の代表の発言（CHARACTER D3）と、声の候補のコメント（D4）。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { ENDINGS, LINE_KEYS, line, workOf } from '../../src/activity/lines.js';
import { SPECIES_REACTIONS, allTemplates, voiceCandidates } from '../../src/activity/comments.js';
import { loadParamFiles } from '../helpers/params.js';

const PARAMS = loadParamFiles();
const qs = (m) => api.quickStart({ params: PARAMS, seeds: api.seedsFromMaster(m) });

const VOICE = Object.freeze({
  name: 'VT-03', firstPerson: '我', call: 'みんな', fanName: null, mark: null, title: '竜の見習い騎士', speciesId: 'SP07', occupationId: 'JB01',
  statusId: 'ST04', viewerCall: '騎士さま', greeting: { opening: 'ようこそ。', closing: 'またね。' }, style: 'soft', catchphrase: { kind: 'custom', text: 'にゃ' },
});
const ARGS = Object.freeze({
  'activity.debut': { kind: 'video', theme: 't', themeLabel: 'ゲーム実況', no: 1 },
  'activity.milestone.subscribers': { count: 1000 },
  'activity.milestone.views': { kind: 'music', theme: 't', themeLabel: '歌', no: 2, views: 10000 },
  'activity.stream.trial': { done: true },
  'activity.stream.special': {},
  'activity.buzz': { kind: 'shorts', theme: 't', themeLabel: 'ダンス', no: 3 },
  'activity.anniversary': { years: 3, works: 40, subscribers: 1200 },
  'activity.costume': { first: true, live: false },
  'activity.birthday': { first: true, live: true, month: 9, day: 23 },
  'activity.peer.collab': { peerId: 'pf1', peer: 'VF-01', peerKind: 'creator', mode: 'stream', first: true, reunion: false },
  'activity.peer.graduate': { peerId: 'pf2', peer: 'VF-02', peerKind: 'creator' },
  'activity.selfIntro': {},
  'activity.fanArt': { introduced: true, first: true },
  'activity.endurance': { first: true },
});
// 性別・年齢を推定する語（34.5、AT107）。
const GENDER_AGE = ['彼', '男', '女', '姫', '娘', 'お兄', 'お姉', '少年', '少女', 'おじ', 'おば', '坊', '嬢'];
// 口癖の型の、最後の文の終わり方。
const PRESET_ENDS = { dayo: /だよ。$/, noja: /のじゃ。$/, desuwa: /わ。$/, ssu: /っす。$/ };

function runToResult(game) {
  for (let i = 0; i < 100000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') {
      const pending = game.view('pending');
      game.choose(pending.decisionId, pending.options[0].id);
    } else game.advance();
  }
  if (game.status === 'EPILOGUE') game.finishEpilogue();
  return game;
}

test('AT108（一部）・AT107（一部）: 全部の発言の文が8つの語尾の型に答え、口癖は最後の文に1回だけで、性別・年齢の語がない', () => {
  assert.equal(ENDINGS.length, 8);
  for (const key of LINE_KEYS) {
    for (const style of ['polite', 'soft', 'casual']) {
      for (const ending of ENDINGS) {
        const voice = { ...VOICE, style };
        const text = line(key, ARGS[key], { voice, ending });
        assert.ok(typeof text === 'string' && text.length > 0, `${key} ${ending}`);
        assert.ok(!/undefined|null|\{|\}/.test(text), text);
        assert.match(text, /[。！]$/);
        for (const w of GENDER_AGE) assert.ok(!text.replace(VOICE.title, '').includes(w), `${text} has ${w}`);
        const count = (w) => text.split(w).length - 1;
        if (ending === 'custom') assert.equal(count('にゃ'), 1, text);
        else assert.equal(count('にゃ'), 0, text);
        const sentences = text.split(/(?<=[。！])/).filter(Boolean);
        if (PRESET_ENDS[ending]) assert.match(sentences[sentences.length - 1], PRESET_ENDS[ending]);
        // 前の文は声の口調だけで書き、口癖の型の終わり方を持たない。
        for (const s of sentences.slice(0, -1)) for (const re of Object.values(PRESET_ENDS)) assert.ok(!re.test(s), text);
      }
    }
  }
  // 発言のない記録と、配信しなかった試しの配信には発言がない。
  assert.equal(line('activity.release', {}, { voice: VOICE, ending: 'soft' }), null);
  assert.equal(line('activity.stream.trial', { done: false }, { voice: VOICE, ending: 'soft' }), null);
  // 差し込む語は文字のまま（書式や式として扱わない）。
  const odd = { ...VOICE, name: '${x}%s<b>', title: null, catchphrase: { kind: 'custom', text: '$&' } };
  const text = line('activity.debut', ARGS['activity.debut'], { voice: odd, ending: 'custom' });
  assert.ok(text.includes('${x}%s<b>') && text.includes('よろしく$&'), text);
});

test('person・activity: 公開された「VTuberとしての出来事」に、その時の名義の声で発言が付き、ほかの記録には付かない', () => {
  let setup = api.pickSetupItem({ params: PARAMS, setup: qs(3), key: 'v.characterProfile.catchphrase', id: 'CS05_04' });
  setup = api.pickSetupItem({ params: PARAMS, setup, key: 'v.persona.label', text: '星のしずく' });
  const game = api.startRun({ params: PARAMS, setup });
  for (let i = 0; i < 400 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') {
      const pending = game.view('pending');
      game.choose(pending.decisionId, pending.options[0].id);
    } else game.advance();
  }
  const events = game.view('events');
  const withLine = events.filter((e) => e.lineNo !== null);
  assert.ok(withLine.length >= 2);
  for (const e of withLine) {
    assert.equal(e.visibility ?? 'public', 'public');
    assert.ok(typeof e.line === 'string' && e.line.length > 0);
  }
  assert.ok(events.filter((e) => e.lineNo === null).every((e) => e.line === null));
  const debut = withLine[withLine.length - 1];
  assert.ok(debut.line.includes('星のしずく'), debut.line);
  // 口癖（〜ですわ）は発言の番号が3で割って1余るものだけ。
  for (const e of withLine) assert.equal(/わ。$/.test(e.line), e.lineNo % 3 === 1, `${e.lineNo}: ${e.line}`);
});

test('person・activity: 声の候補のコメントは表示する数のうち1件までで、総数と表示する数は声があってもなくても同じ', () => {
  assert.deepEqual(voiceCandidates(null, 'stream'), []);
  assert.deepEqual(voiceCandidates({ ...VOICE, fanName: null, mark: null, viewerCall: null, speciesId: 'SP01' }, 'stream'), []);
  assert.ok(voiceCandidates({ ...VOICE, fanName: 'ほしぞら組', mark: '★' }, 'stream').includes('ほしぞら組です！'));
  assert.ok(!('SP01' in SPECIES_REACTIONS));
  // ファンネーム・推しマークを書いた人生と、書かない人生（同じシード）。
  let setup = api.pickSetupItem({ params: PARAMS, setup: qs(9), key: 'v.characterProfile.fanName', text: 'ほしぞら組' });
  setup = api.pickSetupItem({ params: PARAMS, setup, key: 'v.characterProfile.mark', id: 'CS10_01' });
  setup = api.pickSetupItem({ params: PARAMS, setup, key: 'v.mainActivity', id: 'CS92_03' });
  const plainSetup = api.pickSetupItem({ params: PARAMS, setup: qs(9), key: 'v.mainActivity', id: 'CS92_03' });
  const a = runToResult(api.startRun({ params: PARAMS, setup }));
  const b = runToResult(api.startRun({ params: PARAMS, setup: plainSetup }));
  const streams = a.view('activity.streams').items.length;
  assert.ok(streams > 10, `streams ${streams}`);
  let mixed = 0;
  for (let index = 0; index < streams; index += 1) {
    const x = a.view('activity.comments', { target: 'stream', index });
    const y = b.view('activity.comments', { target: 'stream', index });
    assert.equal(x.total, y.total);
    assert.equal(x.shown.length, y.shown.length);
    const voiceShown = x.shown.filter((t) => t.includes('ほしぞら組') || t.includes('★'));
    assert.ok(voiceShown.length <= 1);
    if (voiceShown.length === 1) mixed += 1;
    assert.ok(y.shown.every((t) => !t.includes('ほしぞら組') && !t.includes('★')));
  }
  assert.ok(mixed > 0 && mixed < streams, `${mixed} of ${streams}`);
  const works = a.view('activity.works', { sort: 'top', limit: 5 }).items;
  for (const w of works) {
    const x = a.view('activity.comments', { target: 'release', id: w.id });
    const y = b.view('activity.comments', { target: 'release', id: w.id });
    assert.equal(x.total, y.total);
    assert.equal(x.shown.length, y.shown.length);
  }
});

test('AT132（一部）: 発言の文とコメントの候補に、実在の企業・学校・団体を表す語がない', () => {
  const REAL = ['株式会社', '有限会社', '学園', '大学', '高校', '中学', '小学', '協会', '財団', '事務所'];
  const texts = [...LINE_KEYS.flatMap((key) => ENDINGS.map((ending) => line(key, ARGS[key], { voice: { ...VOICE, title: null, name: 'VT-01' }, ending }))), ...allTemplates()];
  for (const t of texts) for (const w of REAL) assert.ok(!t.includes(w), `${t} has ${w}`);
});

test('person・activity: 作品の呼び方は種類を2回言わない（題材の名前が種類を表すときは題材の名前だけ）', () => {
  assert.equal(workOf({ kind: 'music', themeLabel: 'アップテンポの歌ってみた' }), 'アップテンポの歌ってみた');
  assert.equal(workOf({ kind: 'video', themeLabel: 'ゲーム実況' }), 'ゲーム実況の動画');
  assert.equal(workOf({ kind: 'stream_video', themeLabel: '企画動画' }), '企画動画');
  assert.equal(workOf({ kind: 'stream_video', themeLabel: '配信の振り返り' }), '配信の振り返りの動画');
  assert.equal(workOf({ kind: 'shorts', themeLabel: 'ダンス' }), 'ダンスのショート動画');
  const themes = Object.entries(PARAMS.activity.entries).filter(([k]) => k.startsWith('themes.'));
  for (const [name, entry] of themes) {
    const kind = name.slice('themes.'.length);
    for (const [, label] of entry.value) {
      const text = line('activity.milestone.views', { kind, themeLabel: label, views: 10000 }, { voice: VOICE, ending: 'polite' });
      for (const word of ['歌ってみた', '動画']) assert.ok(text.split(word).length - 1 <= 1, text);
    }
  }
});

test('person・activity: 「はじめて」の試しの配信は名義ごとに最初の1回だけで、後の試しの配信は「また」', () => {
  assert.ok(line('activity.stream.trial', { done: true, first: true }, { voice: VOICE, ending: 'polite' }).startsWith('はじめて'));
  assert.ok(line('activity.stream.trial', { done: true, first: false }, { voice: VOICE, ending: 'polite' }).startsWith('また'));
  const game = runToResult(api.startRun({ params: PARAMS, setup: qs(1) }));
  const trials = game.view('events').filter((e) => e.line && /生配信/.test(e.line)).reverse();
  assert.ok(trials.length >= 2, `${trials.length} trial streams`);
  assert.ok(trials[0].line.startsWith('はじめて'));
  assert.ok(trials.slice(1).every((e) => !e.line.includes('はじめて')));
});

test('person・activity: 再生の節目と話題の作品の発言は、チャンネルで最初にその節目に届いた作品と、最初に話題になった作品だけ', () => {
  const game = runToResult(api.startRun({ params: PARAMS, setup: qs(3) }));
  const events = game.view('events');
  const views = events.filter((e) => e.line && /回(も)?再生/.test(e.line));
  const buzz = events.filter((e) => e.line && /たくさんの人が見て|すごく見られてる/.test(e.line));
  const thresholds = PARAMS.activity.entries['milestones.releaseViews'].value;
  const channels = game.view('personas').filter((p) => p.channelId !== null).length;
  assert.ok(views.length >= 1 && views.length <= thresholds.length * channels, `${views.length} view lines`);
  assert.ok(buzz.length >= 1 && buzz.length <= channels, `${buzz.length} buzz lines`);
  // 発言のない節目の記録はそのまま残る（記録の数は変えない）。
  assert.ok(events.filter((e) => /再生が.*回を超えた/.test(e.text)).length > views.length);
});
