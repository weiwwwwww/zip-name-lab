import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { inspect, plan, rewrite, candidate, crc32 } from '../src/archive.mjs';
import { example, stored } from '../src/sample.mjs';
const text = s => Buffer.from(s, 'utf8');
const hex = s => Buffer.from(s, 'hex');
const raw = b => b.arrayBuffer().then(a => Buffer.from(a));
const record = name => ({ raw: text(name), flags: 0x800 });
const contents = async (zip, e) => raw(zip.file.slice(e.start, e.start + e.compressed));
const selection = { encoding: 'gb18030', overrides: { 2: 'shift_jis' } };

test('compare first, never resolve an ambiguous legacy name automatically', async () => {
  const zip = await inspect(example());
  assert.equal(plan(zip).blocked, 2);
  assert.throws(() => rewrite(zip), { code: 'choose', entry: 1 });
  assert.equal(candidate(zip.entries[1], 'utf-8'), null);
  assert.equal(candidate(zip.entries[1], 'shift_jis'), '表紙/うみ.txt');
  assert.equal(candidate(zip.entries[0], 'gb18030'), '资料/春日清单.txt');
  assert.equal(plan(zip, {encoding: 'utf-8'}).blocked, 2);
});

test('mixed locales round trip and second run is byte-identical', async () => {
  const orig = example(), before = await raw(orig);
  const source = await inspect(orig);
  const out = rewrite(source, selection);
  const zip = await inspect(out);
  assert.deepEqual(zip.entries.map(e => e.name), ['资料/春日清单.txt', '表紙/うみ.txt', 'Read me.txt']);
  assert.equal(plan(zip).blocked, 0);
  for (const [i, e] of zip.entries.entries()) {
    assert.equal(e.flags, 2048);
    assert.equal(new DataView(e.local.buffer).getUint16(6, true), 2048);
    assert.deepEqual(await contents(zip, e), await contents(source, source.entries[i]));
  }
  assert.deepEqual(await raw(orig), before);
  assert.deepEqual(await raw(rewrite(zip)), await raw(out));
});
test('Big5, Korean, Western, CP437 and unmarked Unicode', async () => {
  for (const [rawName, encoding, expected] of [
    [hex('b8eaaec62fb24db3e62e747874'), 'big5', '資料/清單.txt'],
    [hex('c0dab7e12fbfa9b8a72e747874'), 'euc-kr', '자료/여름.txt'],
    [hex('636166e92e747874'), 'windows-1252', 'café.txt'],
    [hex('636166822e747874'), 'cp437', 'café.txt'],
    [text('🌏/été.txt'), 'utf-8', '🌏/été.txt']
  ]) {
    const old = await inspect(stored([{raw:rawName}]));
    const out = await inspect(rewrite(old, {encoding}));
    assert.equal(out.entries[0].name, expected);
  }
});
function field(type, name, translated) {
  const data = text(translated), meta = Buffer.alloc(9);
  meta.writeUInt16LE(type); meta.writeUInt16LE(data.length + 5, 2); meta[4] = 1;
  meta.writeUInt32LE(crc32(name), 5);
  return Buffer.concat([meta, data]);
}
test('Info-ZIP Unicode tags are checked; unrelated extras and archive comment survive', async () => {
  assert.equal(crc32(text('123456789')), 0xcbf43926);
  const name = hex('d6d0cec42e747874'), comment = hex('d6d0cec4');
  const other = Buffer.from([0x55, 0x54, 5, 0, 1, 0, 0, 0, 0]); // Extended Timestamp
  const extra = Buffer.concat([field(0x7075, name, '中文.txt'), field(0x6375, comment, '中文'), other]);
  const zip = await inspect(stored([{raw:name, extra, comment}], text('Keep me')));
  assert.equal(zip.entries[0].locked, true);
  const converted = await inspect(rewrite(zip));
  assert.equal(converted.entries[0].name, '中文.txt');
  assert.equal(converted.entries[0].commentText, '中文');
  assert.deepEqual(Buffer.from(converted.entries[0].extra.data), other);
  assert.deepEqual(Buffer.from(converted.entries[0].localExtra), other);
  assert.equal(Buffer.from(converted.end.subarray(22)).toString(), 'Keep me');
  extra[5] ^= 1;
  assert.equal(plan(await inspect(stored([{raw:name,extra}]))).blocked, 1);
});
test('legacy comments converted in the same encoding as names', async () => {
  const zip = await inspect(stored([{ raw: text('ok.txt'), comment: hex('d6d0cec4') }]));
  assert.equal(plan(zip).blocked, 1);
  const next = await inspect(rewrite(zip, {encoding:'gb18030'}));
  assert.equal(next.entries[0].commentText, '中文');
});
test('different spellings must not collapse into one destination', async () => {
  for (const names of [['one', 'ONE'], ['é', 'e\u0301'], ['S/', 'S'], ['x', 'x/foo'], ['a/x','a'], ['a','a']]) {
    const z = await inspect(stored(names.map(record)));
    assert.equal(plan(z).blocked, 2);
    assert.throws(() => rewrite(z), {code:'collision'});
  }
  const ok = await inspect(stored(['a/f', 'a/', 'a/g'].map(record)));
  assert.equal(plan(ok).blocked, 0);
});
test('refuse unsafe or non-portable paths', async () => {
  for (const name of ['../top','/top','bad./doc','a//b','a\\..\\b','NUL.txt','d:x','trailing ','b\u0000c']) {
    const z = await inspect(stored([record(name)]));
    assert.throws(() => rewrite(z), {code:'path'});
  }
});
test('unsupported formats stop before output', async () => {
  for (const [data,code] of [
    [new Blob([text('hello')]), 'structure'],
    [stored([{raw:text('yes'), flags:1}]),'encrypted'],
    [stored([{raw:text('a'),extra:hex('01000000')}]),'zip64'],
    [stored([{raw:hex('ff'),flags:0x800}]), 'utf8'],
    [stored([{raw:text('go'),extra:hex('ff')}]), 'extras']
  ]) await assert.rejects(inspect(data), {code});
  const data = await raw(example());
  data[30] ^= 1;
  await assert.rejects(inspect(new Blob([data])), {code:'mismatch'});
});
test('empty archive and canceled read', async () => {
  const z = await inspect(stored([]));
  assert.equal(rewrite(z).size,22);
  const stop = new AbortController(); stop.abort();
  await assert.rejects(inspect(example(), {signal:stop.signal}), {name:'AbortError'});
});

// Build a compressed archive independently of the browser demo.
test('DEFLATE body and optional data descriptors copied verbatim', async () => {
  const data = text('One day at the seaside. '.repeat(300)), body = deflateRawSync(data);
  const name = hex('93fa967b8cea2e747874'), crc = crc32(data);
  for (const tailSize of [0, 12, 16]) {
    const l = Buffer.alloc(30), h = Buffer.alloc(46), d = Buffer.alloc(tailSize), end = Buffer.alloc(22);
    l.writeUInt32LE(0x04034b50); l.writeUInt16LE(20,4); l.writeUInt16LE(tailSize ? 8 : 0,6);
    l.writeUInt16LE(8,8); l.writeUInt16LE(name.length,26);
    h.writeUInt32LE(0x02014b50); h.writeUInt16LE(20,4); l.copy(h,6,4,30);
    h.writeUInt32LE(crc,16); h.writeUInt32LE(body.length,20); h.writeUInt32LE(data.length,24);
    if (tailSize) {
      if (tailSize === 16) d.writeUInt32LE(0x08074b50);
      h.copy(d, tailSize - 12, 16, 28);
    } else h.copy(l,14,16,28);
    end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1,8); end.writeUInt16LE(1,10);
    end.writeUInt32LE(h.length+name.length,12); end.writeUInt32LE(l.length+name.length+body.length+d.length,16);
    const original = await inspect(new Blob([l,name,body,d,h,name,end]));
    const converted = await inspect(rewrite(original,{encoding:'shift_jis'}));
    const e = converted.entries[0];
    assert.equal(e.name,'日本語.txt');
    assert.deepEqual(await contents(converted,e),body);
    assert.deepEqual(inflateRawSync(await contents(converted,e)),data);
    assert.deepEqual(await raw(converted.file.slice(e.start+e.compressed,e.end)),d);
  }
});
