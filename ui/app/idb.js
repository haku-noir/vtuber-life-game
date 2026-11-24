// ブラウザの IndexedDB の保存の置き場（UI D11）と比較の元（ERA D13）。saves.js の置き場の形を満たす薄い層。
// IndexedDB の入口（window.indexedDB）は引数で受け取る。

const DB_NAME = 'vtuber-life';
const STORE = 'saves';
const VERSION = 1;

export function openIdbBackend(factory) {
  return new Promise((resolve, reject) => {
    if (!factory || typeof factory.open !== 'function') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    let request;
    try {
      request = factory.open(DB_NAME, VERSION);
    } catch (error) {
      reject(error);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(backendFor(db));
    };
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
    request.onblocked = () => reject(new Error('IndexedDB is blocked'));
  });
}

function transaction(db, mode, body) {
  return new Promise((resolve, reject) => {
    let t;
    try {
      t = mode === 'readwrite' ? db.transaction(STORE, mode, { durability: 'strict' }) : db.transaction(STORE, mode);
    } catch (error) {
      reject(error);
      return;
    }
    const finish = body(t.objectStore(STORE));
    t.oncomplete = () => resolve(finish ? finish() : undefined);
    t.onerror = () => reject(t.error ?? new Error('IndexedDB transaction failed'));
    t.onabort = () => reject(t.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function backendFor(db) {
  return {
    read() {
      return transaction(db, 'readonly', (store) => {
        const a = store.get('current');
        const b = store.get('previous');
        return () => ({ current: a.result ?? null, previous: b.result ?? null });
      });
    },
    // 1つの取引の中で「今」を「1つ前」へ移し、新しい記録を「今」に入れる。途中で失敗すれば両方とも前のまま。
    writeSwap(record) {
      return transaction(db, 'readwrite', (store) => {
        const get = store.get('current');
        get.onsuccess = () => {
          if (get.result) store.put(get.result, 'previous');
          store.put(record, 'current');
        };
        return null;
      });
    },
    restorePrevious() {
      return transaction(db, 'readwrite', (store) => {
        const get = store.get('previous');
        get.onsuccess = () => {
          if (get.result) store.put(get.result, 'current');
        };
        return null;
      });
    },
    // 比較の元（ERA D13）。同じ置き場の別の鍵に1件だけ置く。
    readCompare() {
      return transaction(db, 'readonly', (store) => {
        const a = store.get('compareBase');
        return () => a.result ?? null;
      });
    },
    writeCompare(record) {
      return transaction(db, 'readwrite', (store) => {
        store.put(record, 'compareBase');
        return null;
      });
    },
  };
}
