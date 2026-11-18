// 画面の調整値 params/ui.json（ARCHITECTURE D11 の形）を、点区切りの名前から入れ子の値にする（UI D14）。

export function unwrapUiParams(file) {
  if (!file || file.schema !== 'vtl-params-1' || file.area !== 'ui' || !file.entries) throw new TypeError('params/ui.json の形が違います');
  const values = {};
  for (const name of Object.keys(file.entries).sort()) {
    const parts = name.split('.');
    let node = values;
    for (const part of parts.slice(0, -1)) {
      if (!(part in node)) node[part] = {};
      node = node[part];
    }
    node[parts[parts.length - 1]] = JSON.parse(JSON.stringify(file.entries[name].value));
  }
  return values;
}
