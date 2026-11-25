// 確認カード・人物ダイジェスト・特徴と、開始後の読取り person.profile（PERSON D10）。
// 文は開始設定（setup.person、setup.runSetup、setup.provenance）と人物の調整値だけから作る。

import { CUSTOM, METHOD_LABELS } from './items.js';
import { voiceFrom } from './voice.js';
import {
  ITEM_LABELS, REGION_LABELS, appearanceLine, axisLabel, backgroundPhrase, childAges, debutLine,
  dispositionLine, distanceLabel, formatLine, fullDate, householdLine, jobName, profileLine, shortLabel, styleLabel,
  topicLabel, yearMonth, MOTIVATION_LINES,
} from './text.js';

const years = (months) => Math.floor(months / 12);

function rowOf(list, id) {
  return list.find((r) => r.id === id) ?? null;
}

function hobbyRecords(person) {
  return person.career.experience.filter((r) => r.source === 'hobby');
}

const recordHours = (r) => years(r.endAgeMonths - r.startAgeMonths) * r.hoursPerYear;

// 趣味の練習の時間が多い軸（同じなら軸の順）。
function likedAxes(params, person) {
  return hobbyRecords(person)
    .map((r) => ({ axis: r.axes[0], hours: recordHours(r), order: params.skills.axes.indexOf(r.axes[0]) }))
    .sort((a, b) => b.hours - a.hours || a.order - b.order)
    .slice(0, params.describe.maxLikes)
    .map((x) => x.axis);
}

function workText(person) {
  const bg = person.background;
  if (bg.kind === 'employment') return bg.label;
  if (bg.kind === 'education') return `${bg.label}（${profileLine('student')}）`;
  return jobName(person.work.profile);
}

function experienceText(params, person) {
  const bg = person.background;
  if (bg.kind === 'experience') return bg.label.endsWith('経験') ? `${bg.label}がある` : `${bg.label}の経験がある`;
  const liked = likedAxes(params, person);
  if (liked.length > 0) {
    const rec = hobbyRecords(person).find((r) => r.axes[0] === liked[0]);
    const span = years(rec.endAgeMonths - rec.startAgeMonths);
    const going = person.ageMonthsAtStart - rec.endAgeMonths <= params.describe.ongoingWithinMonths;
    return going ? `${axisLabel(params, liked[0])}を${span}年ほど続けている` : `${axisLabel(params, liked[0])}を${span}年ほど続けた経験がある`;
  }
  return '表現活動の経験はほとんどない';
}

function streamExperience(person) {
  return person.background.id === 'BG05' ? 'ゲーム実況の経験がある' : '配信の経験はない';
}

// 候補の表示名か自由入力の語（CHARACTER D5）。
function labelOf(cp, name, list) {
  if (cp[name] === CUSTOM) return cp.custom[name];
  const row = rowOf(list, cp[name]);
  return row ? shortLabel(row.label) : null;
}

function valueOf(cp, name, list) {
  if (cp[name] === CUSTOM) return cp.custom[name];
  const row = rowOf(list, cp[name]);
  return row ? row.value : null;
}

function titleText(params, cp) {
  const v = params.v;
  let statusText = labelOf(cp, 'status', v.statuses);
  const status = rowOf(v.statuses, cp.status);
  if (status && status.requiresFormerTitle) {
    if (cp.formerTitle === CUSTOM) statusText = `元${cp.custom.formerTitle}`;
    else if (cp.formerTitle) statusText = `元${shortLabel((rowOf(v.occupations, cp.formerTitle) ?? rowOf(v.statuses, cp.formerTitle)).label)}`;
    else statusText = `${statusText}（前の肩書きは空欄）`;
  }
  return `${labelOf(cp, 'occupation', v.occupations)}／${statusText}`;
}

function nameText(runSetup) {
  return runSetup.persona.nameId === null ? runSetup.persona.label : `${runSetup.persona.label}（テスト用のID）`;
}

function callText(params, cp) {
  if (cp.call === params.v.callFanName.id) return params.v.callFanName.value;
  return valueOf(cp, 'call', params.v.call);
}

// 開始時の夢の題（DREAM D4。公演の夢は役割を添える）。
function dreamText(params, dream) {
  if (dream === null) return 'まだ決めていない';
  const row = params.v.dreams.find((r) => JSON.stringify(r.dream) === JSON.stringify(dream));
  return row ? row.label : '決めている';
}

function methodText(item) {
  return `${METHOD_LABELS[item.method] ?? item.method}［${item.class}］`;
}

function buildCard(params, setup) {
  const { person, runSetup, provenance } = setup;
  const cp = runSetup.characterProfile;
  const liked = likedAxes(params, person);
  return {
    title: 'この人の人生が始まります',
    person: [
      { label: '始まり', text: yearMonth(person.startDate) },
      { label: '年齢', text: `${person.ageAtStart}歳` },
      { label: '住まい', text: REGION_LABELS[person.life.region] },
      { label: '仕事', text: workText(person) },
      { label: '家族', text: householdLine(person.household) },
      { label: '好み', text: liked.length > 0 ? liked.map((a) => axisLabel(params, a)).join('、') : 'これから見つける' },
      { label: '経験', text: person.background.id === 'BG05' ? experienceText(params, person) : `${experienceText(params, person)}。${streamExperience(person)}` },
    ],
    v: [
      { label: '名前', text: nameText(runSetup) },
      { label: '一人称', text: valueOf(cp, 'firstPerson', params.v.firstPerson) },
      { label: '種族', text: labelOf(cp, 'species', params.v.species) },
      { label: '職業・地位', text: titleText(params, cp) },
      { label: 'キャラ', text: styleLabel(runSetup.personaStyle, params.v.personaStyles) },
      { label: '主活動', text: formatLine(runSetup.persona) },
      { label: '夢', text: dreamText(params, runSetup.dream) },
    ],
    method: `開始年の決め方: ${methodText(provenance.items['person.startYear'])}`,
  };
}

function buildDigest(params, setup) {
  const { person, runSetup } = setup;
  const scenes = [];
  const liked = likedAxes(params, person);
  if (liked.length > 0) {
    const rec = hobbyRecords(person).find((r) => r.axes[0] === liked[0]);
    const going = person.ageMonthsAtStart - rec.endAgeMonths <= params.describe.ongoingWithinMonths;
    const span = years(rec.endAgeMonths - rec.startAgeMonths);
    scenes.push({
      age: years(rec.startAgeMonths),
      text: `${years(rec.startAgeMonths)}歳のころ、${axisLabel(params, liked[0])}を始めた。${going ? 'いまも続けている。' : `${span}年ほど続けた。`}`,
    });
  }
  const bg = person.background;
  const bgRecord = [...person.career.employment, ...person.career.education, ...person.career.experience].find((r) => r.backgroundId === bg.id);
  const startAge = years(bgRecord.startAgeMonths);
  const phrase = backgroundPhrase(bg);
  let bgText;
  if (bg.kind === 'education') bgText = `${startAge}歳で、${phrase}に通い始めた。`;
  else if (bg.kind === 'experience') bgText = `${startAge}歳から、${phrase}に打ち込んだ。`;
  else if (bg.lifeProfile === 'care' || bg.lifeProfile === 'homemaker') bgText = `${startAge}歳のころから、${phrase}が暮らしの中心になった。`;
  else bgText = `${startAge}歳から、${phrase}を続けている。`;
  scenes.push({ age: startAge, text: bgText });
  scenes.sort((a, b) => a.age - b.age);
  const family = person.household.status === 'single' && person.household.children.length === 0 ? '' : `${householdLine(person.household)}。`;
  scenes.push({ age: person.ageAtStart, text: `いまは${REGION_LABELS[person.life.region]}で暮らし、${profileLine(person.work.profile)}。${family}` });
  scenes.push({ age: person.ageAtStart, text: `${MOTIVATION_LINES[person.life.motivation]}そして、Vとして活動することにした。` });
  scenes.push({ age: person.ageAtStart, text: `${fullDate(person.startDate)}、${runSetup.persona.label}としてデビューする。${debutLine(runSetup.persona)}` });
  return scenes.map((s) => ({ age: s.age, ageText: `${s.age}歳`, text: s.text }));
}

function buildTraits(params, setup) {
  const { person } = setup;
  const out = [];
  const strong = params.skills.axes
    .map((axis, order) => ({ axis, order, value: person.skillsInitial[axis] }))
    .filter((x) => x.value >= params.describe.strongSkillMin)
    .sort((a, b) => b.value - a.value || a.order - b.order)
    .slice(0, 2);
  for (const s of strong) out.push(`${axisLabel(params, s.axis)}は得意`);
  out.push(profileLine(person.work.profile));
  out.push(streamExperience(person));
  const hh = person.household;
  if (hh.children.length > 0) out.push('子育てをしながら暮らしている');
  else if (hh.status !== 'single') out.push(hh.status === 'dating' ? '交際中の相手がいる' : '家族と暮らしている');
  out.push(`${REGION_LABELS[person.life.region]}に住んでいる`);
  return out.slice(0, params.describe.maxTraits);
}

function buildSkills(params, person) {
  return params.skills.axes.map((axis) => ({ id: axis, label: axisLabel(params, axis), value: person.skillsInitial[axis] }));
}

// 差込口 setup.describe（核の describeSetup から呼ばれる）。
export function describe({ params, setup }) {
  return {
    card: buildCard(params, setup),
    digest: buildDigest(params, setup),
    traits: buildTraits(params, setup),
    skills: buildSkills(params, setup.person),
  };
}

function careerRows(params, person) {
  const c = person.career;
  const rows = [];
  const add = (r, text) => rows.push({
    from: years(r.startAgeMonths),
    to: r.endAgeMonths === null ? null : years(r.endAgeMonths),
    text: `${years(r.startAgeMonths)}歳〜${r.endAgeMonths === null ? 'いま' : `${years(r.endAgeMonths)}歳`}: ${text}`,
  });
  for (const r of c.employment) add(r, r.backgroundId ? person.background.label : jobName(r.profile));
  for (const r of c.education) add(r, person.background.label);
  for (const r of c.experience) add(r, r.source === 'background' ? person.background.label : `${axisLabel(params, r.axes[0])}の練習`);
  rows.sort((a, b) => a.from - b.from);
  return rows.map((r) => r.text);
}

function dispositionSummary(params, person) {
  return params.disposition.axes
    .map((axis, order) => ({ axis, order, value: person.coreDisposition[axis] }))
    .sort((a, b) => Math.abs(b.value - 0.5) - Math.abs(a.value - 0.5) || a.order - b.order)
    .slice(0, params.describe.dispositionLines)
    .map((x) => dispositionLine(x.axis, x.value));
}

function characterRows(params, runSetup) {
  const cp = runSetup.characterProfile;
  const v = params.v;
  const greeting = valueOf(cp, 'greeting', v.greeting);
  const prof = valueOf(cp, 'profile', v.profile);
  const motif = valueOf(cp, 'motif', v.motif);
  const tags = valueOf(cp, 'tags', v.tags);
  // 自由入力の設定の年齢は年齢だけを持つ。
  let profText = `設定の年齢 ${prof.age}`;
  if (prof.birthday) {
    const [mm, dd] = prof.birthday.split('-').map(Number);
    profText = `${mm}月${dd}日・${prof.age}・${prof.heightCm}cm`;
  }
  return [
    { label: '一人称', text: valueOf(cp, 'firstPerson', v.firstPerson) },
    { label: '呼びかけ', text: callText(params, cp) },
    { label: 'ファンネーム', text: valueOf(cp, 'fanName', v.fanName) },
    { label: '種族・存在', text: labelOf(cp, 'species', v.species) },
    { label: 'Vの職業・地位', text: titleText(params, cp) },
    { label: '口癖', text: valueOf(cp, 'catchphrase', v.catchphrase) },
    { label: '挨拶', text: `「${greeting.opening}」「${greeting.closing}」` },
    { label: '設定の誕生日・年齢・身長', text: profText },
    { label: 'モチーフ・色', text: `${motif.motif}・${motif.color}` },
    { label: 'タグ', text: tags.activity || tags.fanArt ? [tags.activity, tags.fanArt].filter(Boolean).join('、') : 'なし' },
    { label: '推しマーク', text: valueOf(cp, 'mark', v.mark) },
    { label: '口調', text: valueOf(cp, 'speech', v.speech) },
    { label: '世界観', text: valueOf(cp, 'world', v.world) },
    { label: '設定の家族・出自', text: valueOf(cp, 'family', v.family) },
  ];
}

// 読取り person.profile（開始後の「この人について」。UI D3 の見出しの所属もここから読む）。
export function profile(params, setup) {
  const { person, runSetup, provenance } = setup;
  const d = describe({ params, setup });
  return {
    ...d,
    disposition: dispositionSummary(params, person),
    career: careerRows(params, person),
    household: householdLine(person.household),
    children: person.household.children.length > 0 ? childAges(person.household.children) : null,
    v: {
      name: runSetup.persona.label,
      mainActivity: formatLine(runSetup.persona),
      appearance: appearanceLine(runSetup.appearance),
      personaStyle: styleLabel(runSetup.personaStyle, params.v.personaStyles),
      policy: `${distanceLabel(runSetup.policy.distance)}${runSetup.policy.voiceTraining ? '、ボイトレを続ける' : ''}`,
      topics: topicLabel(runSetup.topics),
      character: characterRows(params, runSetup),
    },
    provenance: Object.entries(provenance.items).map(([key, p]) => ({ key, label: ITEM_LABELS[key] ?? key, how: methodText(p), layer: p.layer })),
  };
}

// 結果の振り返りの節「Vとしての設定」（番号30。CHARACTER D1）。名義ごとに、名前・肩書き・一人称・呼びかけ・口癖・挨拶。
export function vSection(ctx) {
  const params = ctx.params;
  const setup = ctx.state.setup;
  const blocks = [];
  for (const p of ctx.persona.list()) {
    const cp = p.settings && p.settings.characterProfile ? p.settings.characterProfile : setup.runSetup.characterProfile;
    const voice = voiceFrom(params, p.label, cp);
    blocks.push({ type: 'text', textKey: 'person.summary.persona', args: { name: voice.name, title: voice.title } });
    blocks.push({
      type: 'pairs',
      items: [
        { labelKey: 'person.summary.firstPerson', value: voice.firstPerson },
        { labelKey: 'person.summary.call', value: voice.call },
        { labelKey: 'person.summary.catchphrase', value: valueOf(cp, 'catchphrase', params.v.catchphrase) },
        { labelKey: 'person.summary.fanName', value: voice.fanName },
        { labelKey: 'person.summary.mark', value: voice.mark },
        { labelKey: 'person.summary.greeting', value: voice.greeting.opening },
      ],
    });
  }
  return { titleKey: 'person.summary.title', args: {}, blocks };
}
