import { inspect, plan, rewrite, choices, candidate, optional } from './archive.mjs';
import { example } from './sample.mjs';

const $ = id => document.getElementById(id);
const labels = {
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
  compare: ['Two encodings in one demo ZIP', '示例里有两种编码'],
  change: ['Switching views keeps your picks', '切换对照编码会保留已选结果'],
  apply: ['Use for all', '全部选用'],
  reset: ['Reset picks', '重置选择'],
  choose: ['Pick a name', '请选择编码'],
  pending: ['Needs review', '只看待确认项'],
  search: ['Filter by filename', '按文件名筛选'],
  left: ['Encoding A', '对照编码 A'],
  right: ['Encoding B', '对照编码 B'],
  pages: ['Pages', '页数'],
  prev: ['Previous page', '上一页'],
  next: ['Next page', '下一页'],
  save: ['Save UTF-8 ZIP', '另存 UTF-8 副本'],
  ready: ['Ready to save', '可以另存了'],
  done: ['Download requested', '已请求浏览器下载'],
  detail: ['File contents stay byte-for-byte the same.', '只处理名称和相关目录信息，文件内容原样保留。'],
  locked: ['Already readable', '无需修改'],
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
let zh = navigator.language.toLowerCase().startsWith('zh');
const t = k => (labels[k] || labels.unsupported)[zh ? 1 : 0];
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
let current = null, options = {}, report = null, job = null;
let page = 0, sent = false;
const perPage = 32;
function menu(el, selected, allowEmpty = false) {
  el.replaceChildren();
  if (allowEmpty) el.add(new Option(t('choose'), ''));
  for (const c of choices) el.add(new Option(codeNames[c], c));
  el.value = selected;
}
function translate() {
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  document.title = 'ZipName Lab · ' + t('title');
  $('lang').textContent = zh ? 'English' : '中文';
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  for (const id of ['prev','next','left','right','find']) $(id).setAttribute('aria-label',t(id === 'find' ? 'search' : id));
  $('find').placeholder = t('search');
  $('board').setAttribute('aria-label', zh ? '文件名对照' : 'Filename comparison');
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
  options.overrides[id] = code;
  refresh();
}

function makeRow(r) {
  const item = current.zip.entries[r.id - 1];
  const row = cell('div', 'row');
  row.dataset.entry = r.id;
  row.append(cell('span', 'id', String(r.id).padStart(2,'0')));
  if (r.locked) {
    const fixed = cell('div','fixed');
    fixed.append(cell('span','','✓'),nameSpan(r.name));
    row.append(fixed, cell('span','source', r.source));
    if (r.comment) { const note = cell('span','alt','✎ '); note.append(nameSpan(r.comment)); row.append(note); }
  } else {
    const a = $('left').value, b = $('right').value;
    for (const [code, side] of [[a,'A'], [b,'B']]) {
      const active = r.source === code;
      const handler = cell('button','name' + (active ? ' on' : ''));
      const s = candidate(item, code);
      const c = item.commentText ?? optional(item.comment, code);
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
  if (r.issue && r.issue !== 'choose') row.append(cell('span','why',t(r.issue)));
  return row;
}
function render() {
  $('board').hidden = !current;
  if (!current) return;
  const { zip, demo, name } = current;
  const { rows, blocked } = report;
  $('name').textContent = name;
  $('stats').textContent = rows.length + ' ' + t('files') + ' · ' + sizeText(zip.file.size);
  $('badge').textContent = t(demo ? 'demo' : 'yours');
  $('sample').textContent = t(demo ? 'download' : 'sample');
  $('toggle').textContent = t(demo ? 'compare' : 'change');
  const needsChoice = rows.some(r => !r.locked);
  $('tools').hidden = !needsChoice;
  $('toggle').hidden = !needsChoice;
  $('step').textContent = t(needsChoice ? 'step' : rows.length ? 'locked' : 'empty');
  $('filter').hidden = rows.length <= 8;
  const str = $('find').value.toLowerCase().trim();
  const shown = rows.filter(r => {
    if ($('pending').checked && !r.issue) return false;
    if (!str) return true;
    const e = zip.entries[r.id - 1];
    return [r.name,candidate(e,$('left').value),candidate(e,$('right').value)].some(v => v?.toLowerCase().includes(str));
  });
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
  $('detail').textContent = t(blocked ? 'review' : sent ? 'saved' : 'detail');
}
function refresh() {
  if (!current) return;
  sent = false;
  const active = document.activeElement;
  const old = active.closest('.row')?.dataset.entry, code = active.dataset.encoding;
  report = plan(current.zip, options);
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
  current = report = null;
  options = { encoding: '', overrides: {} };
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
      options.overrides = { 1:'gb18030', 2:'shift_jis' };
    }
    job = null;
    refresh();
  } catch (e) {
    if (job === controller) { job = null; alertError(e); }
  } finally {
    if (!job) $('progress').hidden = true;
  }
}
const demoArchive = () => loadFile(example(), 'mixed-names.zip', true);
$('open').onclick = () => $('file').click();
$('file').onchange = () => {
  const file = $('file').files[0];
  if (file) loadFile(file, file.name);
};
$('lang').onclick = () => { zh = !zh; translate(); };
$('sample').onclick = () => current?.demo ? downloadBlob(example(),'mixed-names.zip') : demoArchive();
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
    const copy = rewrite(current.zip, options);
    downloadBlob(copy,current.name.replace(/\.zip$/i,'') + '-utf8.zip');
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
  $('all-' + key).onclick = () => { options = {encoding:side.value,overrides:{}}; refresh(); };
}
$('reset').onclick = () => { options = {encoding:'',overrides:{}}; refresh(); };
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
demoArchive();
