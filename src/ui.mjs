import { inspect, plan, rewrite, choices } from './archive.mjs';
import { example, collection, windowsExample } from './sample.mjs';
import { japanese } from './ja.mjs';
import { compare, matching, picker } from './review.mjs';

const $ = id => document.getElementById(id);
const labels = {
  winPunctuation: ['Preview a compatible name above.', '点上方的预览按钮查看替换结果。'],
  winPair: ['Another entry may use the same name. Preview the numbered copy above.', '与其他名称冲突。可在上方预览加序号的副本。'],
  windowsDemo: ["Windows example","Windows 示例"],
  originalDemo: ["Encoding demo","乱码示例"],
  winTitle: ["Fix ZIP names for Windows.","让 ZIP 文件名适配 Windows"],
  winIntro: ["Two files would both become 15-40.txt. Check how a number keeps them apart, then save a new ZIP.","两个名字改完都叫 15-40.txt？看看怎样给其中一个补上序号，把两个文件都留下。"],
  winPlan: ["Preview {n} renames","预览 {n} 处改名"],
  winProblem: ["Some names need attention on Windows","部分名称在 Windows 上无法直接使用"],
  winExplain: ["Preview replacements for incompatible characters and reserved names. Add numbers to avoid duplicates.","预览不兼容字符和保留名称的替换结果，遇到重名自动加序号。"],
  winCount: ["{n} names change in the new ZIP","新副本将改名 {n} 项"],
  winScope: ["File data stays the same. Links inside files will still use the old names.","文件内容保持不变。文档中的链接仍使用旧名称。"],
  winBack: ["Use original names","撤销改名"],
  winSave: ["Save Windows copy","另存 Windows 副本"],
  winChanges: ["Renamed only","只看改名项"],
  winAll: ["Check the names before saving","保存前核对文件名"],
  winExport: ["Save name changes (JSON)","下载改名清单 (JSON)"],
  winFrom: ["Original name","原名称"],
  winTo: ["New copy","副本中的名称"],
  winChanged: ["Renamed","已改名"],
  winSame: ["Unchanged","保留原名"],
  component: ["A path component would exceed 255 UTF-16 units. Shorten it in the original.","路径中的名称会超过 255 个 UTF-16 单元，请先缩短原名称。"],
  winRules: ["Windows preview is optional. It replaces colons with hyphens, other unsupported punctuation with underscores and removes trailing spaces and dots. It prefixes reserved names and numbers conflicts. Check total path length at the destination. The JSON report contains private filenames.","Windows 预览可选。冒号改为短横线，其他不支持的标点改为下划线，去掉末尾的空格和句点。保留名加前缀，重名加序号。请确认解压后的完整路径长度。JSON 清单含原文件名，请妥善保管。"],
  local: ['OFFLINE · ON YOUR DEVICE', '本机处理 · 可离线使用'],
  title: ['Fix garbled ZIP filenames.', '修复 ZIP 文件名乱码'],
  intro: ['Compare encodings side by side. Save a UTF-8 copy without unpacking or uploading your files.', '对照两种编码，逐项选出正确的文件名。另存 UTF-8 副本，无需解压或上传文件。'],
  open: ['Choose a ZIP', '选择 ZIP 文件'],
  drop: ['or drop it anywhere', '或将文件拖到页面上'],
  demo: ['SAMPLE', '示例'],
  yours: ['LOCAL', '本机'],
  clear: ['Clear', '清空'],
  sample: ['Try the sample', '试试示例'],
  download: ['Get original ZIP ↓', '下载原始示例 ↓'],
  step: ['Pick the readable name in each row', '每行选一个能看懂的名字'],
  compare: ['Picks filled in for you. Reset to try it yourself.', '示例已选好，点「重置选择」自己试试。'],
  remainingAction: ['Show all to review', '查看全部待确认项'],
  doneArea: ['All {n} entries ready', '全部 {n} 项已确认'],
  change: ['Switching views keeps your picks', '切换对照编码会保留已选结果'],
  apply: ['Fill {n}', '填入 {n} 项'],
  undo: ['Undo', '撤销'],
  redo: ['Redo', '重做'],
  larger: ['Try 72 files', '试试 72 个文件'],
  smaller: ['3-file demo', '三项示例'],
  unfilter: ['Clear filters', '清除筛选'],
  matches: ['{n} of {total} entries', '匹配 {n} / {total} 项'],
  quick: ['Find by folder', '按目录搜索'],
  batch: ['Fill applies to readable, unpicked matches on all pages. Your existing picks stay in place.', '仅填入筛选结果中能解码且尚未选择的项，含其他页。保留你已有的选择。'],
  bulkDemo: ['Search for 资料/ and fill A. Clear the filter, then fill B.', '搜「资料/」填入 A，清除筛选后填入 B。'],
  reset: ['Reset picks', '重置选择'],
  choose: ['Pick a name', '请选择编码'],
  pending: ['Needs review', '只看待确认项'],
  search: ['Find a folder or filename', '查找目录或文件名'],
  left: ['Encoding A', '对照编码 A'],
  right: ['Encoding B', '对照编码 B'],
  pages: ['Pages', '页数'],
  prev: ['Previous page', '上一页'],
  next: ['Next page', '下一页'],
  save: ['Save UTF-8 ZIP', '另存 UTF-8 副本'],
  ready: ['Ready to save', '可以另存了'],
  done: ['Download requested', '已请求浏览器下载'],
  detail: ['File contents stay byte-for-byte the same.', '只处理名称和相关目录信息，文件内容原样保留。'],
  locked: ['Names already marked or ASCII', '已有编码或使用 ASCII'],
  saved: ['Check your downloads. The original was left alone.', '请查看浏览器下载列表，原压缩包保持不变。'],
  busy: ['Reading directory…', '正在读取文件目录…'],
  unsupported: ['Could not read this file. Try an ordinary ZIP.', '无法读取该文件，请选取普通 ZIP 文件。'],
  encrypted: ['Password-protected ZIPs are not supported.', '不处理带密码的压缩包。'],
  special: ['Special files and symbolic links are not supported.', '不处理特殊文件或符号链接。'],
  mismatch: ['The directory and entry headers disagree.', '目录与文件头信息不一致。'],
  method: ['Only Store and Deflate entries are supported.', '仅支持存储和 Deflate 压缩。'],
  structure: ['Expected a standard ZIP with matching headers.', '请使用结构完整的标准 ZIP。'],
  split: ['Split archives are not supported.', '不支持分卷压缩包。'],
  utf8: ['A name or comment marked UTF-8 is invalid.', '标为 UTF-8 的文件名或备注无效。'],
  extras: ['An extra field is incomplete.', '压缩包的扩展信息不完整。'],
  zip64: ['ZIP64 and archives of 4 GiB or larger are not supported.', '不支持 ZIP64 或大小达到 4 GiB 的文件。'],
  limit: ['Archive directory too large. See limits below.', '文件目录过大，请查看下方限制。'],
  decode: ['Cannot decode name or comment. Pick another encoding.', '无法读取名称或备注，请尝试另一种编码。'],
  invalid: ['Unreadable', '无法解码'],
  path: ['This path is not portable. It cannot be saved here.', '这个路径无法跨系统使用，不能另存。'],
  long: ['Name or comment exceeds the ZIP field size.', '文件名或备注长度超限。'],
  collision: ['Two names could refer to the same path. Check your choices.', '多个名称会指向同一路径，请更换编码。'],
  empty: ['Empty archive', '空压缩包'],
  none: ['No matching entries.', '没有符合条件的条目。'],
  review: ['Review the highlighted entries before saving.', '请先确认全部待处理项。'],
  files: ['entries', '项'],
  unresolved: ['to review', '项待确认'],
  how: ['How it works & limits', '原理与限制'],
  limits: ['For ordinary ZIPs below 4 GiB. Up to 20,000 entries, 32 MiB of directory data, 8 MiB of names and file comments. No ZIP64, encryption, split archives or symbolic links. The tool does not check whether file contents are intact.', '适用于小于 4 GiB 的普通 ZIP。最多 2 万项，目录上限 32 MiB，文件名与备注共 8 MiB。不支持 ZIP64、加密、分卷、符号链接，不检查压缩内容是否完整。'],
  privacy: ['Names and file comments are converted locally. File data is copied as compressed slices. No file upload, analytics, or saved history. Close the tab to discard your selections.', '名称和文件备注在本地转换，文件数据按原压缩块复制。不上传文件、不做访问统计、不保存历史。关闭标签页即清除本次选择。'],
  support: ['Correctly tagged Unicode names are kept. For legacy names, A and B are previews. Choose either one, or use the row menu for another encoding. This cannot restore names already replaced by question marks.', '已正确标记的 Unicode 名称会保留。旧编码可在 A、B 两栏中选择，也可在每行菜单里选择其他编码。已经变成问号的原始名称无法还原。'],
  offline: ['Offline download ↗', '下载离线版 ↗'],
  one: ['Please choose one ZIP at a time.', '一次请选择一个 ZIP 文件。'],
  override: ['Selected', '已选'],
  cancel: ['Cancel', '取消'],
  noUpload: ['Reading locally', '正在本机读取']
};
const codeNames = {
 'utf-8':'UTF-8', gb18030:'GB18030 / GBK', shift_jis:'Shift_JIS', big5:'Big5',
 'euc-kr':'EUC-KR', cp437:'CP437', 'windows-1252':'Windows-1252'
};
const landing = /^#(zh|en|ja)(?:\/(windows))?$/.exec(location.hash);
const locale = landing?.[1] ?? navigator.language.toLowerCase().split('-')[0];
let language = locale === 'zh' ? 'zh-CN' : locale === 'ja' ? 'ja' : 'en';
const t = k => language === 'ja' ? (japanese[k] || japanese.unsupported)
  : (labels[k] || labels.unsupported)[language === 'zh-CN' ? 1 : 0];
const sizeText = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KiB' : (n / 1048576).toFixed(1) + ' MiB';
const cell = (tag, cls, s) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (s != null) n.textContent = s;
  return n;
};
const nameSpan = s => {
  const span = cell('bdi', 'path', s);
  span.setAttribute('dir', 'auto');
  return span;
};
let current = null, options = picker(), report = null, job = null;
let sides = [], batches = [];
let decoded = null, proposed = null, winMode = false, renamed = 0;
let page = 0, sent = false;
const perPage = 32;
function menu(el, selected, allowEmpty = false) {
  el.replaceChildren();
  if (allowEmpty) el.add(new Option(t('choose'), ''));
  for (const c of choices) el.add(new Option(codeNames[c], c));
  el.value = selected;
}
function translate() {
  document.documentElement.lang = language;
  document.title = 'ZipName Lab · ' + t('title');
  $('lang').value = language;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  for (const id of ['prev','next','left','right','find']) $(id).setAttribute('aria-label',t(id === 'find' ? 'search' : id));
  $('find').placeholder = t('search');
  $('board').setAttribute('aria-label', t('step'));
  render();
}
function alertError(e) {
  $('error').hidden = false;
  $('error').textContent = t(e.code) + (e.entry ? ' (#' + e.entry + ')' : '');
}
function downloadBlob(blob, name) {
  const link = document.createElement('a'), url = URL.createObjectURL(blob);
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function changePick(id, code) {
  if (options.change([id], code)) refresh();
}

function makeRow(r) {
  const item = current.zip.entries[r.id - 1];
  const row = cell('div', 'row');
  row.dataset.entry = r.id;
  row.append(cell('span', 'id', String(r.id).padStart(2,'0')));
  if (winMode) {
    row.classList.add('remap');
    const from = cell('div','old-path'), to = cell('div','new-path');
    from.append(nameSpan(r.original ?? r.name));
    to.append(nameSpan(r.name));
    if (r.original) row.classList.add('changed');
    row.append(from, cell('span','points','→'), to, cell('span','result-tag', t(r.original ? 'winChanged' : 'winSame')));
    return row;
  }
  if (r.locked) {
    const fixed = cell('div','fixed');
    fixed.append(cell('span','',r.issue ? '!' : '✓'),nameSpan(r.name));
    row.append(fixed, cell('span','source', r.source));
    if (r.comment) { const note = cell('span','alt','✎ '); note.append(nameSpan(r.comment)); row.append(note); }
  } else {
    const a = $('left').value, b = $('right').value;
    for (const [code, side] of [[a,'A'], [b,'B']]) {
      const active = r.source === code;
      const handler = cell('button','name' + (active ? ' on' : ''));
      const { name: s, comment: c } = sides[side === 'A' ? 0 : 1].values[r.id - 1];
      handler.type = 'button';
      handler.disabled = s == null || c == null;
      handler.setAttribute('aria-pressed',String(active));
      handler.title = codeNames[code];
      handler.dataset.encoding = code;
      const lines = cell('span', 'lines');
      lines.append(nameSpan(s ?? t('invalid')));
      if (item.comment.length) { const sub = cell('small','','✎ '); sub.append(nameSpan(c ?? t('invalid'))); lines.append(sub); }
      handler.append(cell('span','letter',active ? '✓' : side), lines);
      handler.addEventListener('click', () => changePick(r.id, code));
      row.append(handler);
    }
    const d = cell('div','decision'), codes = cell('select');
    codes.setAttribute('aria-label', t('override') + ' #' + r.id);
    menu(codes,r.source,true);
    codes.onchange = () => changePick(r.id, codes.value);
    d.append(codes);
    row.append(d);
    if (r.name && ![a,b].includes(r.source)) {
      const note = cell('span','alt',t('override') + ' · ');
      note.append(nameSpan(r.name));
      if (r.comment) note.append(' ✎ ', nameSpan(r.comment));
      row.append(note);
    }
  }
  if (r.issue && r.issue !== 'choose') {
    const hint = proposed ? (r.issue === 'path' ? 'winPunctuation' : 'winPair') : r.issue;
    row.append(cell('span','why',t(hint)));
  }
  return row;
}
function render() {
  const exercise = current?.demo === 'windows';
  $('main-title').textContent = t(exercise ? 'winTitle' : 'title');
  document.querySelector('[data-t="intro"]').textContent = t(exercise ? 'winIntro' : 'intro');
  document.title = 'ZipName Lab · ' + $('main-title').textContent;
  $('board').hidden = !current;
  $('board').classList.toggle('preview-names', winMode);
  if (!current) return;
  const { zip, demo, name } = current;
  const { rows, blocked } = report;
  $('name').textContent = name;
  $('stats').textContent = rows.length + ' ' + t('files') + ' · ' + sizeText(zip.file.size);
  $('badge').textContent = t(demo ? 'demo' : 'yours');
  $('sample').textContent = t(demo ? 'download' : 'sample');
  $('windows-sample').hidden = !demo;
  $('windows-sample').textContent = t(exercise ? 'originalDemo' : 'windowsDemo');
  $('larger').hidden = !demo || exercise;
  $('rename').hidden = !proposed;
  $('rename').classList.toggle('active',winMode);
  $('rename-title').textContent = t(winMode ? 'winCount' : 'winProblem').replace('{n}',renamed);
  $('rename-text').textContent = t(winMode ? 'winScope' : 'winExplain');
  const switcher = $('switch-names');
  switcher.textContent = t(winMode ? 'winBack' : 'winPlan').replace('{n}',renamed);
  switcher.setAttribute('aria-pressed',String(winMode));
  switcher.className = winMode ? 'secondary' : 'solid';
  $('name-key').hidden = $('name-map').hidden = !winMode;
  $('pending-label').textContent = t(winMode ? 'winChanges' : 'pending');
  $('save-label').textContent = t(winMode ? 'winSave' : 'save');
  $('larger').textContent = t(demo === 'bulk' ? 'smaller' : 'larger');
  $('toggle').textContent = t(demo === 'bulk' ? 'bulkDemo' : demo ? 'compare' : 'change');
  const needsChoice = !winMode && rows.some(r => !r.locked);
  $('tools').hidden = !needsChoice;
  $('toggle').hidden = !needsChoice;
  $('step').textContent = t(winMode ? 'winAll' : needsChoice ? 'step' : proposed ? 'winProblem' : rows.length ? 'locked' : 'empty');
  $('step').parentElement.hidden = !!proposed && !needsChoice;
  $('filter').hidden = demo !== 'bulk' && (demo || rows.length <= 1);
  const keys = ['left', 'right'];
  sides = keys.map((key, i) => {
    const code = $(key).value;
    return sides[i]?.code === code ? sides[i] : compare(zip, code);
  });
  const query = $('find').value, pending = $('pending').checked;
  const { shown, picks } = winMode
    ? { shown:windowsMatches(rows, query, pending), picks:[[],[]] }
    : matching(rows, sides, query, pending);
  batches = picks;
  $('count').textContent = t('matches').replace('{n}', shown.length).replace('{total}', rows.length);
  $('unfilter').hidden = !(query || pending);
  $('undo').disabled = !options.canUndo;
  $('redo').disabled = !options.canRedo;
  $('reset').disabled = !rows.some(row => !row.locked && row.source);
  $('scope').hidden = !needsChoice || $('filter').hidden;
  $('scope').textContent = t('batch');
  const more = $('remaining-action');
  $('progress-bar').hidden = rows.length <= 8 || winMode;
  $('remaining').textContent = blocked ? blocked + ' ' + t('unresolved')
    : sent ? t('done') : t('doneArea').replace('{n}', rows.length);
  more.textContent = t(blocked ? 'remainingAction' : winMode ? 'winSave' : 'save');
  more.className = blocked ? 'link' : 'solid';
  keys.forEach((key, i) => {
    const btn = $('all-' + key);
    btn.textContent = t('apply').replace('{n}', picks[i].length);
    btn.disabled = !picks[i].length;
    btn.hidden = $('filter').hidden && !picks.some(list => list.length);
    btn.setAttribute('aria-label', btn.textContent + ' · ' + codeNames[sides[i].code]);
  });
  const shortcuts = [...new Set(sides.flatMap(s => s.shortcuts))];
  $('quick').replaceChildren();
  $('quick').hidden = !needsChoice || !shortcuts.length || !!query;
  if (!$('quick').hidden) {
    $('quick').append(cell('span', '', t('quick')));
    for (const name of shortcuts) {
      const btn = cell('button', 'folder-choice');
      btn.type = 'button';
      btn.append(nameSpan(name));
      btn.onclick = () => {
        $('find').value = name;
        page = 0; render(); $('find').focus({ preventScroll: true });
      };
      $('quick').append(btn);
    }
  }
  const total = Math.ceil(shown.length / perPage);
  page = Math.max(0,Math.min(total - 1,page));
  $('pages').hidden = total <= 1;
  $('page').textContent = (page + 1) + ' / ' + total;
  $('prev').disabled = page === 0;
  $('next').disabled = page + 1 >= total;
  $('rows').replaceChildren(...shown.slice(page * perPage, (page + 1) * perPage).map(makeRow));
  if (!shown.length && rows.length) $('rows').append(cell('p','empty',t('none')));
  $('save').disabled = !!blocked || !rows.length || !!job;
  $('ready').textContent = !rows.length ? t('empty') : blocked ? blocked + ' ' + t('unresolved') : t(sent ? 'done' : 'ready');
  $('detail').textContent = t(proposed && blocked ? 'winPunctuation' : blocked ? 'review' : sent ? 'saved' : 'detail');
}
function windowsMatches(rows, search, changedOnly) {
  const q = search.trim().normalize('NFC').toLowerCase();
  return rows.filter(row => (!changedOnly || row.original !== undefined) &&
    (!q || [row.original,row.name].some(s => s?.normalize('NFC').toLowerCase().includes(q))));
}
function refresh(showPreview = false) {
  if (!current) return;
  sent = false;
  const active = document.activeElement;
  const old = active.closest('.row')?.dataset.entry, code = active.dataset.encoding;
  decoded = plan(current.zip, options);
  proposed = null;
  renamed = 0;
  if (decoded.blocked && decoded.rows.every(r => !r.issue || ['path','collision'].includes(r.issue))) {
    const result = plan(current.zip, { overrides:options.overrides, windows:true });
    if (!result.blocked) {
      renamed = result.rows.filter(r => r.original !== undefined).length;
      if (renamed) proposed = result;
    }
  }
  winMode = showPreview === true && !!proposed;
  report = winMode ? proposed : decoded;
  render();
  if (old && active.tagName !== 'BODY') {
    const row = $('rows').querySelector('[data-entry="' + old + '"]');
    const next = row?.querySelector(code ? '[data-encoding="' + code + '"]' : 'select');
    next?.focus({ preventScroll: true });
  }
}
function clearFile() {
  job?.abort();
  job = null;
  current = report = decoded = proposed = null;
  winMode = false; renamed = 0;
  options = picker(); sides = []; batches = []; sent = false;
  $('quick').replaceChildren(); $('count').textContent = '';
  $('remaining').textContent = $('ready').textContent = '';
  $('file').value = ''; $('find').value = ''; $('pending').checked = false;
  $('progress').hidden = $('error').hidden = true;
  $('progress').replaceChildren();
  $('name').textContent = $('stats').textContent = '';
  $('rows').replaceChildren(); page = 0;
  render();
}
async function loadFile(blob, name, demo = false) {
  clearFile();
  const controller = new AbortController();
  job = controller;
  const note = cell('span','',t('busy')), cancel = cell('button','link',t('cancel'));
  cancel.onclick = () => { clearFile(); $('open').focus(); };
  $('progress').replaceChildren(note,document.createTextNode('  '),cancel);
  $('progress').hidden = false;
  try {
    const zip = await inspect(blob, { signal: controller.signal, onProgress: (n, all) => {
      if (job === controller) note.textContent = t('busy') + ' ' + n + '/' + all;
    } });
    if (job !== controller) return;
    current = { zip, name, demo };
    if (demo) {
      $('left').value = 'gb18030'; $('right').value = 'shift_jis';
      if (demo === true) options = picker({ 1:'gb18030', 2:'shift_jis' });
    }
    job = null;
    refresh(demo === 'windows');
  } catch (e) {
    if (job === controller) { job = null; alertError(e); }
  } finally {
    if (!job) $('progress').hidden = true;
  }
}
const demoArchive = () => loadFile(example(), 'mixed-names.zip', true);
const windowsArchive = () => loadFile(windowsExample(), 'windows-names.zip', 'windows');
$('windows-sample').onclick = () => current?.demo === 'windows' ? demoArchive() : windowsArchive();
$('switch-names').onclick = () => {
  if (!current || !proposed || job) return;
  winMode = !winMode;
  report = winMode ? proposed : decoded;
  $('find').value = '';
  $('pending').checked = false;
  sent = false; page = 0;
  render();
};
$('name-map').onclick = () => {
  if (job || !winMode || !proposed || !current) return;
  const changed = proposed.rows.filter(r=>r.original!==undefined)
    .map(({id,original,name})=>({id,original,name}));
  const data = JSON.stringify(changed,null,2) + '\n';
  downloadBlob(new Blob([data],{type:'application/json'}), 'zip-name-changes.json');
};
$('open').onclick = () => $('file').click();
$('file').onchange = () => {
  const file = $('file').files[0];
  if (file) loadFile(file, file.name);
};
$('lang').onchange = () => { language = $('lang').value; translate(); };
$('sample').onclick = () => current?.demo ? downloadBlob(current.zip.file, current.name) : demoArchive();
$('larger').onclick = () => current?.demo === 'bulk' ? demoArchive() : loadFile(collection(), 'two-folders.zip', 'bulk');
$('clear').onclick = () => {
  clearFile();
  $('progress').hidden = false;
  const btn = cell('button','link',t('sample'));
  btn.onclick = demoArchive;
  $('progress').replaceChildren(btn); $('open').focus();
};
$('save').onclick = () => {
  if (job || !current || !report?.rows.length || report.blocked) return;
  try {
    const copy = rewrite(current.zip, { overrides:options.overrides, windows:winMode });
    downloadBlob(copy,current.name.replace(/\.zip$/i,'') + (winMode ? '-windows.zip' : '-utf8.zip'));
    sent = true; render();
  } catch (e) { alertError(e); }
};
for (const key of ['left','right']) {
  const side = $(key), other = $(key === 'left' ? 'right' : 'left');
  menu(side, key === 'left' ? 'gb18030' : 'shift_jis');
  side.onchange = () => {
    if (other.value === side.value) other.value = choices.find(code => code !== side.value);
    render();
  };
  $('all-' + key).onclick = () => {
    const i = key === 'left' ? 0 : 1;
    if (current && options.change(batches[i], sides[i].code)) refresh();
  };
}
for (const op of ['reset','undo','redo']) {
  $(op).onclick = () => { if (options[op]()) refresh(); };
}
$('remaining-action').onclick = () => {
  if (!current) return;
  if (!report.blocked) { $('save').click(); return; }
  if (proposed) { $('switch-names').focus(); return; }
  $('find').value = ''; $('pending').checked = true;
  page = 0; render();
  const first = $('rows').querySelector('select, button:enabled');
  (first || $('find')).focus({ preventScroll: true });
};
$('unfilter').onclick = () => {
  $('find').value = ''; $('pending').checked = false;
  page = 0; render(); $('find').focus({ preventScroll: true });
};
$('pending').onchange = $('find').oninput = () => { page = 0; render(); };
for (const delta of [-1,1]) $(delta < 0 ? 'prev' : 'next').onclick = () => {
  page += delta; render(); $('filter').scrollIntoView({block:'start'});
};
let dragDepth = 0;
window.addEventListener('dragenter', e => {
  e.preventDefault();
  if (++dragDepth === 1) document.body.classList.add('drag');
});
window.addEventListener('dragleave', () => {
  dragDepth = Math.max(0,dragDepth - 1);
  if (!dragDepth) document.body.classList.remove('drag');
});
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => {
  e.preventDefault();
  dragDepth = 0; document.body.classList.remove('drag');
  const files = e.dataTransfer.files;
  if (files.length !== 1) return alertError({code:'one'});
  loadFile(files[0],files[0].name);
});
translate();
if (landing?.[2] === 'windows') windowsArchive();
else demoArchive();
