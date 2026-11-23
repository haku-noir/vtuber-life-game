// 人物（PersonTemplate）の生成の試験（PERSON D1〜D6）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ageOn } from '../../src/core/calendar.js';
import { bindRng, seedsFromMaster } from '../../src/core/rng.js';
import { pickRow } from '../../src/person/draw.js';
import { generateHousehold } from '../../src/person/household.js';
import { backgroundHours, eligibleCategories, generatePerson, skillFromHours } from '../../src/person/person.js';
import { quickStart } from '../../src/person/quickstart.js';
import { validateSetupData } from '../../src/person/validate.js';
import { PARAMS, allBackgroundIds, sample } from './support.js';

const RETIRED = ['BG06', 'BG07', 'BG08', 'BG09', 'BG10', 'BG11', 'BG13'];

test('AT01: 2016〜2026の全開始年で人物を作れ、seedを順に調べると全年が出る', () => {
  for (let year = 2016; year <= 2026; year += 1) {
    const { person } = generatePerson(PARAMS, seedsFromMaster(year).person, { pin: { startYear: year } });
    assert.equal(person.startYear, year);
    assert.equal(ageOn(person.birthDay, person.startDate), person.ageAtStart);
  }
  const seen = new Set(sample(2000).map((s) => s.person.startYear));
  assert.deepEqual([...seen].sort(), PARAMS.start.years);
  const ages = sample(2000).map((s) => s.person.ageAtStart);
  assert.ok(Math.min(...ages) >= 18 && Math.max(...ages) <= 45);
  assert.ok(ages.filter((a) => a >= 23 && a <= 27).length > ages.filter((a) => a >= 38 && a <= 42).length * 3, 'ages peak around 25');
});

test('AT11（一部）: Shortsは2021年以降だけ生まれる（初期の所属は年代の領域が決める。ERA D7）', () => {
  const list = sample(10000);
  for (const s of list) {
    if (s.runSetup.persona.format === 'shorts') assert.ok(s.person.startYear >= 2021, 'shorts before 2021');
    assert.equal(s.person.affiliation, undefined, 'the person has no initial affiliation');
  }
  for (const value of ['video', 'shorts', 'music', 'stream']) assert.ok(list.some((s) => s.runSetup.persona.format === value), value);
  for (const s of list) assert.equal(s.runSetup.persona.liveMode, s.runSetup.persona.format === 'stream' ? 'regular' : 'off');
});

test('person: 主活動の重みに開始年ごとの倍率が掛かり、黎明期は動画が多く配信が少ない（ERA D2）', () => {
  const share = (years, format) => {
    const list = sample(10000).filter((s) => years.includes(s.person.startYear));
    return list.filter((s) => s.runSetup.persona.format === format).length / list.length;
  };
  assert.ok(share([2016, 2017], 'video') > share([2024, 2025], 'video') + 0.1);
  assert.ok(share([2016, 2017], 'stream') < share([2018, 2019], 'stream') - 0.1);
});

test('AT87: 経歴は就業・学習・経験・資格に分かれ、資格を推測せず、学習や経験を職歴にしない', () => {
  for (const s of sample(10000)) {
    const { career, background } = s.person;
    assert.deepEqual(Object.keys(career).sort(), ['education', 'employment', 'experience', 'qualifications']);
    assert.deepEqual(career.qualifications, []);
    const bgIn = (list) => list.filter((r) => r.backgroundId === background.id).length;
    if (background.kind === 'employment') assert.deepEqual([bgIn(career.employment), bgIn(career.education), bgIn(career.experience)], [1, 0, 0]);
    if (background.kind === 'education') assert.deepEqual([bgIn(career.employment), bgIn(career.education), bgIn(career.experience)], [0, 1, 0]);
    if (background.kind === 'experience') assert.deepEqual([bgIn(career.employment), bgIn(career.education), bgIn(career.experience)], [0, 0, 1]);
  }
});

test('AT88（一部）: 経歴の年齢・期間・並行する仕事や学業に矛盾がない（1万人）', () => {
  let students = 0;
  for (const s of sample(10000)) {
    assert.deepEqual(validateSetupData(s, PARAMS), []);
    const { career, ageMonthsAtStart, work } = s.person;
    const ongoingJobs = career.employment.filter((r) => r.endAgeMonths === null);
    assert.equal(ongoingJobs.length, 1);
    for (const r of [...career.employment, ...career.education, ...career.experience]) {
      assert.ok(r.startAgeMonths >= 12 * 12 && r.startAgeMonths <= (r.endAgeMonths ?? ageMonthsAtStart) && (r.endAgeMonths ?? ageMonthsAtStart) <= ageMonthsAtStart);
    }
    if (career.education.some((r) => r.endAgeMonths === null)) {
      students += 1;
      assert.equal(work.profile, 'student');
      assert.ok(work.hoursPerWeek <= PARAMS.work.profiles.student.hoursPerWeek.max);
    }
  }
  assert.ok(students > 0);
});

test('AT114: BG18〜BG30は類型として生成され、重みは仮置きと記録される', () => {
  const seen = new Set(sample(20000).map((s) => s.person.background.id));
  for (let n = 18; n <= 30; n += 1) assert.ok(seen.has(`BG${n}`), `BG${n} was never generated`);
  for (const cat of PARAMS.background.categories) {
    assert.equal(cat.weight, 1);
    for (const c of cat.candidates) assert.equal(c.weight, 1);
  }
});

test('AT136（一部）: BG06〜BG11・BG13は候補にも生成結果にもない', () => {
  const ids = allBackgroundIds();
  for (const id of RETIRED) assert.ok(!ids.includes(id), id);
  assert.deepEqual(PARAMS.background.retiredIds, RETIRED);
  for (const s of sample(20000)) assert.ok(!RETIRED.includes(s.person.background.id));
});

test('AT137: 経歴だけを入れ替えても練習と適性は同じで、技術の差は経歴の経験の時間による差だけ', () => {
  const pinBase = { startYear: 2020, ageAtStart: 30 };
  for (let m = 1; m <= 30; m += 1) {
    const seed = seedsFromMaster(m).person;
    const runs = {};
    for (const id of ['BG31', 'BG32', 'BG33', 'BG18', 'BG03', 'BG24', 'BG22', 'BG20']) {
      runs[id] = generatePerson(PARAMS, seed, { pin: { ...pinBase, backgroundId: id } }).person;
    }
    const hobby = (p) => p.career.experience.filter((r) => r.source === 'hobby').map(({ id, ...rest }) => rest);
    const base = runs.BG31;
    for (const p of Object.values(runs)) {
      assert.deepEqual(hobby(p), hobby(base));
      assert.deepEqual(p.aptitude, base.aptitude);
      assert.deepEqual(p.coreDisposition, base.coreDisposition);
      const records = [...p.career.employment, ...p.career.education, ...p.career.experience.filter((r) => r.source === 'background')];
      const bg = backgroundHours(PARAMS, records, p.ageMonthsAtStart);
      for (const axis of PARAMS.skills.axes) {
        const hobbyHours = hobby(p).filter((r) => r.axes[0] === axis).reduce((sum, r) => sum + ((r.endAgeMonths - r.startAgeMonths) / 12) * r.hoursPerYear, 0);
        assert.equal(p.skillsInitial[axis], skillFromHours(PARAMS, p.aptitude[axis], hobbyHours + bg[axis]));
        const related = (PARAMS.background.categories.flatMap((c) => c.candidates).find((c) => c.id === p.background.id).axes).includes(axis);
        if (!related) assert.equal(p.skillsInitial[axis], base.skillsInitial[axis], `${p.background.id} ${axis}`);
      }
    }
    // 関係する軸のない経歴どうしでは技術が完全に同じ。
    assert.deepEqual(runs.BG22.skillsInitial, runs.BG31.skillsInitial);
    assert.deepEqual(runs.BG20.skillsInitial, runs.BG31.skillsInitial);
  }
});

test('AT139: 年齢帯ごとに2万人（計10万人）で、補正のない職業の既婚の割合が基準値±2ポイント、BG31は90%以上', () => {
  const h = PARAMS.household;
  let bg31 = 0;
  let bg31Married = 0;
  let othersMarriedWithChildren = 0;
  for (const band of h.marriedBase) {
    const top = Math.min(band.maxAge, PARAMS.age.max);
    let n = 0;
    let married = 0;
    for (let i = 0; i < 20000; i += 1) {
      const age = band.minAge + (i % (top - band.minAge + 1));
      const rng = bindRng('person', seedsFromMaster(band.minAge * 100000 + i).person);
      const cat = pickRow(rng, eligibleCategories(PARAMS, 2020, age), 'bgCategory');
      const cand = pickRow(rng, cat.candidates, 'background');
      const { household } = generateHousehold(PARAMS, rng, { ageAtStart: age, ageMonthsAtStart: age * 12 + 6, backgroundId: cand.id, adultAge: 18 });
      const union = household.status === 'married' || household.status === 'partnered';
      if (cand.id === 'BG31') { bg31 += 1; if (union) bg31Married += 1; }
      else if (union && household.children.length > 0) othersMarriedWithChildren += 1;
      if (!(cand.id in h.occupation)) { n += 1; if (union) married += 1; }
    }
    const rate = married / n;
    assert.ok(Math.abs(rate - band.value) <= 0.02, `band ${band.minAge}: ${rate} vs ${band.value}`);
  }
  assert.ok(bg31 > 1000 && bg31Married / bg31 >= 0.9, `BG31 married ${bg31Married}/${bg31}`);
  assert.ok(othersMarriedWithChildren > 0);
});

test('AT93（一部）: 同じseedから同じ人物とVの設定になり、Vシードと世界シードを変えても人物は変わらない', () => {
  for (let m = 0; m < 50; m += 1) {
    const seeds = seedsFromMaster(m);
    const a = quickStart({ params: PARAMS, seeds });
    const b = quickStart({ params: PARAMS, seeds });
    assert.deepEqual(a, b);
    const other = quickStart({ params: PARAMS, seeds: { person: seeds.person, v: (seeds.v ^ 0x5a5a5a5a) >>> 0, world: (seeds.world ^ 1) >>> 0 } });
    assert.deepEqual(other.person, a.person);
  }
});

test('person: 婚姻・家族の初期値は年齢と矛盾せず、ひとり親とBG22の例外を守る', () => {
  for (const s of sample(10000)) {
    const hh = s.person.household;
    for (const c of hh.children) assert.ok(c.ageMonthsAtStart <= s.person.ageMonthsAtStart - 18 * 12);
    if (s.person.background.id === 'BG22') assert.ok(hh.children.length > 0);
    if (hh.singleParent) assert.ok(hh.children.length > 0 && hh.partner?.cohabiting !== true);
    if (hh.status === 'single') assert.equal(hh.partner, null);
  }
});
