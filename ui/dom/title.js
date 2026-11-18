// タイトル（UI D1、D11）。範囲外の入口（少し選ぶ、たねコード、人生の記録）は置かない。

import { h, button, fill } from './h.js';
import { formatYmJa } from '../app/format.js';
import { STORAGE_NOTE } from '../app/labels.js';

const STATUS_TEXT = { RUNNING: '観察中', CHOICE: '選択を待っています', EPILOGUE: '後日談', RESULT: '結果まで見た人生' };

export function createTitle(ctrl, env) {
  const el = h('main', { class: 'screen title-screen' });
  function render() {
    const info = ctrl.titleInfo;
    const fileInput = h('input', {
      type: 'file',
      accept: '.json,application/json',
      class: 'visually-hidden',
      tabindex: '-1',
      'aria-hidden': 'true',
      onchange: async (event) => {
        const file = event.target.files && event.target.files[0];
        event.target.value = '';
        if (!file) return;
        let text = null;
        try {
          text = file.size > env.ui.import.maxBytes ? '' : await file.text();
        } catch {
          text = null;
        }
        ctrl.dispatch('importText', { text, size: file.size });
      },
    });
    fill(el,
      h('h1', { class: 'title-logo' }, 'VTuberの一生'),
      h('p', { class: 'lead' }, '一人のVTuberの人生を、デビューから活動の区切りと後日談まで観察します。'),
      h('div', { class: 'title-actions' },
        button('生まれる（おまかせで始める）', () => ctrl.dispatch('born'), { class: 'primary big', dataset: { focusKey: 'born' } }),
        info
          ? button(['続きから', h('span', { class: 'sub' }, `${info.label}・${formatYmJa(info.ym)}・${STATUS_TEXT[info.status] ?? ''}`)], () => ctrl.dispatch('continue'), { dataset: { focusKey: 'continue' } })
          : null,
        button('ファイルから読み込む', () => fileInput.click(), { dataset: { focusKey: 'import' } }),
        info ? button('ファイルに書き出す', () => env.exportSave(), { dataset: { focusKey: 'export' } }) : null,
        button('設定', () => ctrl.dispatch('openSettings'), { dataset: { focusKey: 'settings' } }),
      ),
      fileInput,
      ctrl.titleMessage ? h('p', { class: 'message', role: 'alert' }, ctrl.titleMessage) : null,
      ctrl.storeAvailable ? null : h('p', { class: 'message', role: 'alert' }, 'このブラウザでは保存を使えません。遊んだ人生は「ファイルに書き出す」で残してください。'),
      h('p', { class: 'note' }, STORAGE_NOTE),
    );
  }
  render();
  return { el, update: render };
}
