// 停止の制御（ARCHITECTURE D7。2.3、6.3、AT04、AT05、AT24）。
// 時間は画面が渡す経過ミリ秒だけで数え、時計を読まない。停止の理由と速度は保存しない。

import { daysInMonthOf, monthStart } from './calendar.js';

export const PAUSE_REASONS = Object.freeze(['manual', 'hidden', 'choice', 'end', 'error']);
const MAX_STEPS_PER_TICK = 16;

export function createSession(game, { speed = 1 } = {}) {
  const core = game.paramSet.values.core;
  const multipliers = core.speed.multipliers;
  const msPerMonth = core.speed.msPerMonthAt1x;
  const maxTickMs = core.session.maxTickMs;
  if (!multipliers.includes(speed)) throw new RangeError(`speed must be one of ${multipliers.join(', ')}`);
  let manual = false;
  let hidden = false;
  let current = speed;
  let generation = 0;
  let accMs = 0; // 次の境界へ向けて貯めた有効時間（1倍速のミリ秒）
  let errorText = null;

  const msPerDay = (day) => msPerMonth / daysInMonthOf(day);

  function rawReasons() {
    const status = game.status;
    return {
      manual,
      hidden,
      choice: status === 'CHOICE',
      end: status === 'EPILOGUE' || status === 'RESULT',
      error: Boolean(game.error || errorText),
    };
  }

  // 理由の組が変わったら generation を増やす。選択の出現・回答・終わり・エラーのように、
  // 停止の制御の外で理由が変わったときも、次に読んだ時点で増える（古い呼出しを見分けられる）。
  let lastSignature = '';
  function sync() {
    const r = rawReasons();
    const signature = PAUSE_REASONS.filter((name) => r[name]).join(',');
    if (signature !== lastSignature) {
      lastSignature = signature;
      generation += 1;
    }
    return r;
  }
  sync();
  generation = 0;

  function reasons() {
    return sync();
  }

  function activeReasons() {
    const r = sync();
    return PAUSE_REASONS.filter((name) => r[name]);
  }

  function bump() {
    generation += 1;
  }

  return {
    // 経過ミリ秒を渡す。停止の理由がなければ有効時間を足し、境界までの所要時間に達したら advance() を呼ぶ。
    // その呼出しで行った advance() の結果の配列を返す。advance() の例外は受け止めてエラーの理由にする。
    tick(elapsedMs) {
      const results = [];
      // 正の数だけを数え、上限で切る（Infinity は上限、NaN・0・負の数は0）。
      const ms = typeof elapsedMs === 'number' && elapsedMs > 0 ? Math.min(elapsedMs, maxTickMs) : 0;
      if (activeReasons().length > 0 || ms === 0) return results;
      let budget = ms * current;
      while (results.length < MAX_STEPS_PER_TICK) {
        const next = game.nextBoundaryDate();
        if (next === null) break;
        const day = game.state.run.date;
        const cost = (next - day) * msPerDay(day);
        if (accMs + budget < cost) {
          accMs += budget;
          break;
        }
        budget -= cost - accMs;
        accMs = 0;
        try {
          results.push(game.advance());
        } catch (error) {
          errorText = error && error.message ? error.message : String(error);
          bump();
          break;
        }
        if (game.status !== 'RUNNING') break;
      }
      sync();
      return results;
    },
    // 手動の理由だけを変える。
    setManual(on) {
      if (manual !== Boolean(on)) {
        manual = Boolean(on);
        bump();
      }
    },
    toggleManual() {
      manual = !manual;
      bump();
      return manual;
    },
    // 非表示の理由だけを変える。戻ったときは、ほかの理由がなければそのまま進む。
    setHidden(on) {
      if (hidden !== Boolean(on)) {
        hidden = Boolean(on);
        bump();
      }
    },
    // 速度を変える。次の境界までの残りの有効時間は保つ。
    setSpeed(x) {
      if (!multipliers.includes(x)) throw new RangeError(`speed must be one of ${multipliers.join(', ')}`);
      if (current !== x) {
        current = x;
        bump();
      }
    },
    get speed() {
      return current;
    },
    get speeds() {
      return [...multipliers];
    },
    get generation() {
      sync();
      return generation;
    },
    get errorText() {
      return game.error ?? errorText;
    },
    reasons,
    activeReasons,
    isRunning() {
      return activeReasons().length === 0;
    },
    // 表示用の状態の名前（2.1）。エラーは ERROR。
    displayState() {
      sync();
      const status = game.status;
      if (game.error || errorText) return 'ERROR';
      if (status === 'CHOICE' || status === 'EPILOGUE' || status === 'RESULT') return status;
      return activeReasons().length > 0 ? 'PAUSED' : 'RUNNING';
    },
    // 今の暦月の有効時間の割合（0〜1。読取り専用。6.3）。月の途中で始めたら開始日の位置から始まる。
    monthProgress() {
      const day = Math.min(game.state.run.date, game.state.run.endDate - 1);
      const into = game.state.run.date - monthStart(day);
      const days = daysInMonthOf(day);
      return Math.min(1, (into + accMs / msPerDay(day)) / days);
    },
  };
}
