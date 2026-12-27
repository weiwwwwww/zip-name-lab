import { nameKey, pathProblem, windowsNames } from './portable.mjs';

// Only ZIP headers are decoded. Entry contents remain slices of the source Blob.
const enc = new TextEncoder();
const limits = { maxFiles: 20000, maxDirectory: 32 * 1024 * 1024, maxNameBytes: 8 * 1024 * 1024 };
const view = a => new DataView(a.buffer, a.byteOffset, a.byteLength);
const u16 = (a, i) => view(a).getUint16(i, true);
const u32 = (a, i) => view(a).getUint32(i, true);
const set16 = (a, i, v) => view(a).setUint16(i, v, true);
const set32 = (a, i, v) => view(a).setUint32(i, v, true);
const high = a => a.some(v => v > 127);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const EFS = 0x800;
const LOCAL = 0x04034b50, CENTRAL = 0x02014b50, END = 0x06054b50;
export const choices = Object.freeze(['utf-8', 'gb18030', 'shift_jis', 'big5', 'euc-kr', 'cp437', 'windows-1252']);
const upper437 = Array.from(
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒ' +
  'áíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐' +
  '└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀' +
  'αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ '
);
const decoders = new Map();
function decode(a, code) {
  if (code === 'cp437') return Array.from(a, b => b < 128 ? String.fromCharCode(b) : upper437[b - 128]).join('');
  if (!choices.includes(code)) throw new TypeError('Unsupported encoding');
  if (!decoders.has(code)) decoders.set(code, new TextDecoder(code, { fatal: true, ignoreBOM: true }));
  return decoders.get(code).decode(a);
}
export function optional(a, code) {
  if (!code) return null;
  try { return decode(a, code); } catch { return null; }
}
export class ZipError extends Error {
  constructor(code, entry = 0) {
    super(code + (entry ? ' (#' + entry + ')' : ''));
    this.code = code;
    this.entry = entry;
  }
}
function check(ok, code, id) {
  if (!ok) throw new ZipError(code, id);
}
function abortIf(signal) {
  if (signal?.aborted) throw new DOMException('Canceled', 'AbortError');
}
async function bytes(file, start, size) {
  check(start >= 0 && size >= 0 && start + size <= file.size, 'structure');
  const data = new Uint8Array(await file.slice(start, start + size).arrayBuffer());
  check(data.length === size, 'structure');
  return data;
}
// Info-ZIP stores a CRC-32 of the old name with its Unicode Path field.
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});
export function crc32(data) {
  let n = 0xffffffff;
  for (const byte of data) n = (n >>> 8) ^ crcTable[(n ^ byte) & 255];
  return (n ^ 0xffffffff) >>> 0;
}
function extras(a, id, name, comment) {
  const keep = [], unicode = {};
  let length = 0;
  for (let p = 0; p < a.length;) {
    check(p + 4 <= a.length, 'extras', id);
    const tag = u16(a, p), len = u16(a, p + 2), end = p + 4 + len;
    check(end <= a.length, 'extras', id);
    check(tag !== 1, 'zip64', id);
    check(tag !== 0x9901 && tag !== 0x0017, 'encrypted', id);
    if (tag === 0x7075 || tag === 0x6375) {
      const key = tag === 0x7075 ? 'name' : 'comment';
      const raw = key === 'name' ? name : comment;
      if (raw && len >= 5 && a[p + 4] === 1 && u32(a, p + 5) === crc32(raw)) {
        const text = optional(a.subarray(p + 9, end), 'utf-8');
        if (text != null) {
          check(unicode[key] == null || unicode[key] === text, 'mismatch', id);
          unicode[key] = text;
        }
      }
    } else {
      keep.push(a.subarray(p, end));
      length += end - p;
    }
    p = end;
  }
  const data = new Uint8Array(length);
  let at = 0;
  for (const chunk of keep) { data.set(chunk, at); at += chunk.length; }
  return { data, ...unicode };
}
async function directory(file) {
  check(file.size < 0xffffffff, 'zip64');
  check(file.size >= 22, 'structure');
  const from = Math.max(0, file.size - 65557);
  const tail = await bytes(file, from, file.size - from);
  let pos = tail.length - 22;
  while (pos >= 0 && !(u32(tail, pos) === END && pos + 22 + u16(tail, pos + 20) === tail.length)) pos--;
  check(pos >= 0, 'structure');
  const end = tail.slice(pos);
  const count = u16(end, 10), size = u32(end, 12), start = u32(end, 16);
  check(count !== 65535 && start !== 0xffffffff && size !== 0xffffffff, 'zip64');
  check(!u16(end, 4) && !u16(end, 6) && u16(end, 8) === count, 'split');
  check(count <= limits.maxFiles && size <= limits.maxDirectory, 'limit');
  check(start + size === from + pos, 'structure');
  return { count, start, end, data: await bytes(file, start, size) };
}

function readEntries(dir) {
  const entries = [];
  let p = 0, total = 0;
  const a = dir.data;
  for (let id = 1; id <= dir.count; id++) {
    check(p + 46 <= a.length && u32(a, p) === CENTRAL, 'structure', id);
    const head = a.subarray(p, p + 46);
    const flags = u16(head, 8), method = u16(head, 10);
    check(!(flags & 0x2041), 'encrypted', id);
    check((method === 0 || method === 8) && !(flags & ~0x080e), 'method', id);
    check(u16(head, 34) === 0, 'split', id);
    const mode = u32(head, 38) >>> 16, kind = mode & 0xf000;
    check(![3, 19].includes(head[5]) || [0, 0x4000, 0x8000].includes(kind), 'special', id);
    const compressed = u32(head, 20), size = u32(head, 24), offset = u32(head, 42);
    check(![compressed, size, offset].includes(0xffffffff), 'zip64', id);
    check(method !== 0 || compressed === size, 'structure', id);
    const n = u16(head, 28), x = u16(head, 30), c = u16(head, 32);
    total += n + c;
    check(total <= limits.maxNameBytes, 'limit', id);
    p += 46;
    check(n && p + n + x + c <= a.length, 'structure', id);
    const raw = a.subarray(p, p + n);
    const comment = a.subarray(p + n + x, p + n + x + c);
    const extra = extras(a.subarray(p + n, p + n + x), id, raw, comment);
    entries.push({ id, raw, comment, extra, flags, method, compressed, size, offset, head });
    p += n + x + c;
  }
  check(p === a.length, 'structure');
  return entries;
}

async function localEntry(file, entry, end, packed) {
  const read = (at, length) => packed ? packed.subarray(at, at + length) : bytes(file, at, length);
  const { id, raw, comment, offset, compressed, flags, method, head } = entry;
  check(offset + 30 + raw.length + compressed <= end, 'structure', id);
  const local = await read(offset, 30);
  check(u32(local, 0) === LOCAL && u16(local, 6) === flags && u16(local, 8) === method, 'mismatch', id);
  const n = u16(local, 26), x = u16(local, 28);
  const start = offset + 30 + n + x;
  check(n === raw.length && start + compressed <= end, 'structure', id);
  const fields = await read(offset + 30, n + x);
  check(same(raw, fields.subarray(0, n)), 'mismatch', id);
  const localExtra = extras(fields.subarray(n), id, raw, comment);
  for (const key of ['name', 'comment']) {
    check(localExtra[key] == null || entry.extra[key] == null || entry.extra[key] === localExtra[key], 'mismatch', id);
  }
  const remainder = end - start - compressed;
  const triple = head.subarray(16, 28);
  if (flags & 8) {
    check(remainder === 12 || remainder === 16, 'structure', id);
    const desc = await read(start + compressed, remainder);
    check(remainder !== 16 || u32(desc, 0) === 0x08074b50, 'mismatch', id);
    check(same(desc.subarray(remainder - 12), triple), 'mismatch', id);
  } else {
    check(!remainder && same(local.subarray(14, 26), triple), 'mismatch', id);
  }
  const known = entry.extra.name ?? localExtra.name;
  const knownComment = entry.extra.comment ?? localExtra.comment;
  const utf = !!(flags & EFS);
  const get = (bytes, trusted) => {
    if (utf) {
      const actual = optional(bytes, 'utf-8');
      check(actual != null, 'utf8', id);
      check(trusted == null || trusted === actual, 'mismatch', id);
      return actual;
    }
    if (trusted != null) return trusted;
    if (!high(bytes)) return decode(bytes, 'utf-8');
    return null;
  };
  entry.name = get(raw, known);
  entry.commentText = get(comment, knownComment);
  entry.locked = entry.name != null && entry.commentText != null;
  entry.source = utf ? 'UTF-8' : known != null ? 'Unicode' : entry.locked ? 'ASCII' : '';
  Object.assign(entry, { local, localExtra: localExtra.data, start, end });
}
export async function inspect(file, { signal, onProgress } = {}) {
  abortIf(signal);
  const dir = await directory(file);
  const entries = readEntries(dir);
  const order = entries.slice().sort((a, b) => a.offset - b.offset);
  check((order[0]?.offset ?? dir.start) === 0, 'structure');
  // Lots of tiny entries can otherwise cost tens of thousands of Blob reads.
  // Keep the compressed region in one bounded window for dense archives only.
  // Larger archives still use source slices, independent of uncompressed size.
  const dense = order.length >= 128 && dir.start <= 16 * 1024 * 1024 && dir.start <= order.length * 8192;
  abortIf(signal);
  const packed = dense ? await bytes(file, 0, dir.start) : null;
  let extraBytes = 0;
  for (let i = 0; i < order.length; i += 24) {
    if (packed && signal && i && i % 1536 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    abortIf(signal);
    const group = order.slice(i, i + 24);
    await Promise.all(group.map((entry, k) => localEntry(file, entry, order[i + k + 1]?.offset ?? dir.start, packed)));
    for (const e of group) extraBytes += e.localExtra.length;
    check(extraBytes <= limits.maxDirectory, 'limit');
    onProgress?.(Math.min(i + group.length, order.length), order.length);
  }
  abortIf(signal);
  return { file, entries, order, end: dir.end, packed };
}
export function candidate(entry, code) {
  const text = entry.name ?? optional(entry.raw, code);
  // A trail byte can look like a backslash in Shift-JIS. Decode before splitting.
  return text == null ? null : text.replaceAll('\\', '/');
}
function conflicts(rows) {
  const index = new Map();
  let nodes = 0;
  const mark = (a, b) => { a.issue = b.issue = 'collision'; };
  for (const r of rows) {
    if (r.issue) continue;
    const dir = r.name.endsWith('/');
    const parts = r.name.replace(/\/$/, '').split('/');
    let branch = index;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i], key = nameKey(part);
      const terminal = i === parts.length - 1;
      if (!branch.has(key)) {
        if (++nodes > 120000) { r.issue = 'limit'; return; }
        branch.set(key, { first: r, spelling: part, next: new Map() });
      }
      const node = branch.get(key);
      if (node.spelling !== part) mark(r, node.first);
      if (node.file) mark(r, node.file);
      if (terminal) {
        if (node.dir || (!dir && node.next.size)) mark(r, node.dir || node.first);
        if (dir) node.dir = r;
        else node.file = r;
      }
      branch = node.next;
    }
  }
}
// Use the same validation for previews and the final whole-archive plan.
export function preview(entry, code) {
  const name = candidate(entry, code);
  const comment = entry.commentText ?? optional(entry.comment, code);
  let issue = '';
  if (!entry.locked && !code) issue = 'choose';
  else if (name == null || comment == null) issue = 'decode';
  else if (pathProblem(name)) issue = 'path';
  else if (enc.encode(name).length > 65535 || enc.encode(comment).length > 65535) issue = 'long';
  return { name, comment, issue };
}

// An unmarked, non-ASCII name requires an explicit choice, even when valid in several encodings.
export function plan(zip, { encoding = '', overrides = {}, windows = false } = {}) {
  const rows = zip.entries.map(e => {
    const code = e.locked ? '' : Object.hasOwn(overrides, e.id) ? overrides[e.id] : encoding;
    return { id: e.id, source: e.locked ? e.source : code, locked: e.locked, ...preview(e, code) };
  });
  if (windows === true && rows.every(r => !r.issue || r.issue === 'path')) {
    const result = windowsNames(rows);
    if (result.issue) rows[result.id - 1].issue = result.issue;
    else for (const [i, name] of result.names.entries()) {
      const r = rows[i];
      if (r.name !== name) r.original = r.name;
      r.name = name;
      r.issue = pathProblem(name) ? 'path' : enc.encode(name).length > 65535 ? 'long' : '';
    }
  }
  conflicts(rows);
  // Never promise a download whose rewritten directory this reader would reject.
  let names = 0, directorySize = 0;
  for (const r of rows) {
    if (r.issue) continue;
    const n = enc.encode(r.name).length + enc.encode(r.comment).length;
    names += n;
    directorySize += 46 + n + zip.entries[r.id - 1].extra.data.length;
    if (names > limits.maxNameBytes || directorySize > limits.maxDirectory) {
      r.issue = 'limit';
      break;
    }
  }
  const blocked = rows.filter(r => r.issue).length;
  return { rows, blocked };
}
export function rewrite(zip, selection = {}) {
  const { rows } = plan(zip, selection);
  const bad = rows.find(r => r.issue);
  if (bad) throw new ZipError(bad.issue, bad.id);
  const parts = [], headers = new Map();
  let pos = 0;
  for (const e of zip.order) {
    const row = rows[e.id - 1], name = enc.encode(row.name), comment = enc.encode(row.comment);
    const local = e.local.slice(), central = e.head.slice();
    set16(local, 6, e.flags | EFS);
    set16(local, 26, name.length); set16(local, 28, e.localExtra.length);
    set16(central, 8, e.flags | EFS);
    set16(central, 28, name.length); set16(central, 30, e.extra.data.length);
    set16(central, 32, comment.length); set32(central, 42, pos);
    headers.set(e, [central, name, e.extra.data, comment]);
    const body = zip.packed ? zip.packed.subarray(e.start, e.end) : zip.file.slice(e.start, e.end);
    parts.push(local, name, e.localExtra, body);
    pos += 30 + name.length + e.localExtra.length + (e.end - e.start);
    check(pos < 0xffffffff, 'zip64');
  }
  const base = pos;
  for (const e of zip.entries) {
    for (const h of headers.get(e)) { parts.push(h); pos += h.length; }
  }
  check(pos + zip.end.length < 0xffffffff, 'zip64');
  const end = zip.end.slice();
  set32(end, 12, pos - base); set32(end, 16, base);
  parts.push(end);
  if (zip.packed && pos + end.length <= 32 * 1024 * 1024) {
    // Avoid constructing a Blob out of more than a hundred thousand tiny parts.
    const copy = new Uint8Array(pos + end.length);
    let cursor = 0;
    for (const part of parts) { copy.set(part, cursor); cursor += part.length; }
    return new Blob([copy], { type: 'application/zip' });
  }
  return new Blob(parts, { type: 'application/zip' });
}
