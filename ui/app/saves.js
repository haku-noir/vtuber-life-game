// 保存の置き場の手順（UI D11）。「今」と「1つ前」の2件を、1つの取引で入れ替えて持つ。
// 置き場（backend）は引数で受け取る。形（すべて Promise を返す）:
//   read() → { current, previous }（各件は記録か null）
//   writeSwap(record) → 1つの取引で previous = current、current = record
//   restorePrevious() → current = previous（読み返しが合わなかったときに戻す）
//   readCompare() → 比較の元の記録か null、writeCompare(record) → 比較の元を置き換える（ERA D13。1件だけ）
// 記録: { text, runId, label, ym, status }（比較の元は startYear も）。保存の文字列は核の game.save() のまま入れる。

function message(error) {
  return error && error.message ? error.message : String(error);
}

function summaryOf(record) {
  return record ? { runId: record.runId, label: record.label, ym: record.ym, status: record.status } : null;
}

function compareSummaryOf(record) {
  return record ? { ...summaryOf(record), startYear: record.startYear ?? null } : null;
}

export function createSaveStore(backend) {
  // 書込みを順番に1つずつ行う（後から頼んだ保存が先に終わらない）。
  let chain = Promise.resolve();
  const queue = (fn) => {
    const p = chain.then(fn, fn);
    chain = p.then(() => undefined, () => undefined);
    return p;
  };

  async function read() {
    if (!backend) return { current: null, previous: null };
    try {
      return await backend.read();
    } catch {
      return { current: null, previous: null };
    }
  }

  async function readCompare() {
    if (!backend || typeof backend.readCompare !== 'function') return null;
    try {
      return (await backend.readCompare()) ?? null;
    } catch {
      return null;
    }
  }

  return {
    get available() {
      return Boolean(backend);
    },

    // 保存の文字列は呼んだ時点で作る（確定済みの状態。ARCHITECTURE D5）。
    // 結果は { ok: true, record } か { ok: false, reason: 'unavailable'|'refused'|'write'|'verify', detail }。
    save(game) {
      if (!backend) return Promise.resolve({ ok: false, reason: 'unavailable' });
      let record;
      try {
        const text = game.save();
        const meta = game.view('meta');
        const header = game.view('header');
        record = { text, runId: meta.runId, label: header.persona.label, ym: header.ym, status: header.status };
      } catch (error) {
        return Promise.resolve({ ok: false, reason: 'refused', detail: message(error) });
      }
      return queue(async () => {
        try {
          await backend.writeSwap(record);
          const back = await backend.read();
          if (!back.current || back.current.text !== record.text) {
            await backend.restorePrevious();
            return { ok: false, reason: 'verify' };
          }
          return { ok: true, record: summaryOf(record) };
        } catch (error) {
          return { ok: false, reason: 'write', detail: message(error) };
        }
      });
    },

    // タイトルに出す要約（なければ null）。
    async peek() {
      await chain;
      return summaryOf((await read()).current);
    },

    // 今の保存の文字列（ファイルへの書出し用）。
    async latestText() {
      await chain;
      const { current } = await read();
      return current ? current.text : null;
    },

    // 比較の元（ERA D13）: 「同じ人を別の年で」を始めるときに、元の人生の結果の保存を1つだけ置く（前の比較の元は置き換える）。
    // 結果は save と同じ形。書いた後に読み返して確かめる（合わなければ失敗。今の保存と1つ前は変えない）。
    setCompareBase(game) {
      if (!backend || typeof backend.writeCompare !== 'function') return Promise.resolve({ ok: false, reason: 'unavailable' });
      let record;
      try {
        const text = game.save();
        const meta = game.view('meta');
        const header = game.view('header');
        record = { text, runId: meta.runId, label: header.persona.label, ym: header.ym, status: header.status, startYear: meta.startYear };
      } catch (error) {
        return Promise.resolve({ ok: false, reason: 'refused', detail: message(error) });
      }
      return queue(async () => {
        try {
          await backend.writeCompare(record);
          const back = await backend.readCompare();
          if (!back || back.text !== record.text) return { ok: false, reason: 'verify' };
          return { ok: true, record: compareSummaryOf(record) };
        } catch (error) {
          return { ok: false, reason: 'write', detail: message(error) };
        }
      });
    },

    // 比較の元の要約（なければ null）と、その保存の文字列。
    async peekCompareBase() {
      await chain;
      return compareSummaryOf(await readCompare());
    },

    async compareBaseText() {
      await chain;
      const record = await readCompare();
      return record ? record.text : null;
    },

    // 今の保存から作る。拒否されたら同じ人生の「1つ前」だけを試す。拒否された保存は消さない。
    async loadLatest(load) {
      if (!backend) return { ok: false, reason: 'unavailable' };
      await chain;
      const { current, previous } = await read();
      if (!current) return { ok: false, reason: 'none' };
      const first = load(current.text);
      if (first.ok) return { ok: true, game: first.game, record: summaryOf(current) };
      if (previous && previous.runId === current.runId && previous.text !== current.text) {
        const second = load(previous.text);
        if (second.ok) return { ok: true, game: second.game, record: summaryOf(previous), fallback: true };
      }
      return { ok: false, reason: first.reason, detail: first.detail };
    },
  };
}

// 試験と、置き場が使えないときの確認のための、記憶の中だけの置き場。
// failWrite: 書込みを失敗させる。corruptReadBack: 読み返しに違う文字列を返す（1回だけ）。
export function createMemoryBackend() {
  const slots = { current: null, previous: null, compare: null };
  const flags = { failWrite: false, corruptReadBack: false };
  return {
    slots,
    flags,
    async read() {
      if (flags.corruptReadBack && slots.current) {
        flags.corruptReadBack = false;
        return { current: { ...slots.current, text: `${slots.current.text}#` }, previous: slots.previous };
      }
      return { current: slots.current, previous: slots.previous };
    },
    async writeSwap(record) {
      if (flags.failWrite) throw new Error('write failed');
      if (slots.current) slots.previous = slots.current;
      slots.current = record;
    },
    async restorePrevious() {
      if (slots.previous) slots.current = slots.previous;
    },
    async readCompare() {
      return slots.compare;
    },
    async writeCompare(record) {
      if (flags.failWrite) throw new Error('write failed');
      slots.compare = record;
    },
  };
}
