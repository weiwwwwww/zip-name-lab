import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inspect, plan, rewrite } from '../src/archive.mjs';
import { collection, stored } from '../src/sample.mjs';
import { compare, matching, picker } from '../src/review.mjs';
import { japanese } from '../src/ja.mjs';

const setup = async () => {
  const zip = await inspect(collection());
  const sides = ['gb18030','shift_jis'].map(code => compare(zip, code));
  const picks = picker();
  const search = (q = '', only = false) => matching(plan(zip, picks).rows, sides, q, only);
  return { zip, sides, picks, search };
};

test('one action for 36 matches across two pages, retaining a manual exception inside and outside', async () => {
  const { zip, picks, sides, search } = await setup();
  assert(sides[0].shortcuts.includes('资料/'));
  assert(sides[1].shortcuts.includes('表紙/')); // contains byte 5c
  picks.change([1, 37], 'cp437');
  const cn = search('资料/');
  assert.equal(cn.shown.length, 36);
  assert.equal(cn.picks[0].length, 35);
  assert.equal(picks.change(cn.picks[0], 'gb18030'), 35);
  assert.equal(picks.overrides[1], 'cp437');
  assert.equal(picks.overrides[37], 'cp437');
  assert.equal(picks.overrides[36], 'gb18030');
  assert.equal(picks.overrides[38], undefined);
  assert.throws(() => rewrite(zip, picks), {code:'choose', entry:38});
  assert.equal(picks.undo(), 35);
  assert.deepEqual(picks.overrides, { 1:'cp437', 37:'cp437' });
  assert.equal(picks.redo(), 35);
  assert.equal(picks.reset(), 37);
  assert.deepEqual(picks.overrides, {});
  assert.equal(picks.undo(), 37);
  assert.equal(picks.change([37], 'shift_jis'), 1);
  assert.equal(picks.canRedo, false);
  assert.equal(picks.redo(), 0);
});

test('a pending-only search, followed by a different filter and a full ZIP round trip', async () => {
  const { zip, picks, search } = await setup();
  const filter = search('表紙/', true);
  picks.change(filter.picks[1], 'shift_jis');
  assert.equal(search('表紙/', true).shown.length, 0);
  assert.equal(search(' 表紙/ ').shown.length, 36);
  assert.deepEqual(search('none').picks, [[], []]);
  assert.equal(search('.TXT', true).shown.length, 36);
  assert.equal(picks.change(search().picks[0], 'gb18030'), 36);
  const out = await inspect(rewrite(zip, picks));
  assert.equal(out.entries.length, 72);
  for (const e of out.entries) {
    const prefix = e.id <= 36 ? '资料/春日-' : '表紙/うみ-';
    assert.equal(e.name, prefix + String((e.id - 1) % 36 + 1).padStart(2, '0') + '.txt');
    assert(e.locked);
  }
});

test('skip fixed names, invalid comments, unrepresentable names and nonportable paths', async () => {
  const zip = await inspect(stored([
    {raw:Buffer.from('OK')},
    {raw:Buffer.from('Café.txt'), flags:0x800},
    {raw:Buffer.from('資料.txt')},
    {raw:Buffer.from('note'), comment:Buffer.from([0xff])},
    {raw:Buffer.from('悪い?.txt')},
    {raw:Buffer.from([0xfd])}
  ]));
  const sides = ['utf-8','cp437'].map(c => compare(zip,c));
  const result = matching(plan(zip).rows, sides);
  assert.deepEqual(result.picks[0], [3]);
  assert.deepEqual(result.picks[1], [3,4,6]);
  assert.deepEqual(matching(plan(zip).rows,sides,'Cafe\u0301').picks, [[],[]]);
  assert.equal(matching(plan(zip).rows,sides,'Cafe\u0301').shown.length, 1);
});

test('a collision outside the current page or text filter always blocks writing', async () => {
  const zip = await inspect(stored([{raw:Buffer.from('file'), comment:Buffer.from('é')},
                                    {raw:Buffer.from('FILE'),comment:Buffer.from('ö')}]));
  const opts = picker();
  const a = compare(zip,'utf-8');
  const ids = matching(plan(zip).rows, [a]).picks[0];
  opts.change(ids, a.code);
  const res = plan(zip,opts);
  assert.equal(res.blocked,2);
  assert.equal(matching(res.rows,[a],'other').shown.length,0);
  assert.throws(() => rewrite(zip,opts), {code:'collision'});
  assert.equal(opts.undo(), 2);
  assert.equal(matching(plan(zip,opts).rows,[a]).picks[0].length,2);
});

test('bounded undo, a fresh picker and a no-op never resurrect other choices', () => {
  const history = picker();
  for (let i = 1; i <= 65; i++) history.change([i],'big5');
  assert.equal(history.change([65],'big5'),0);
  assert.throws(() => history.change([2],'guess'));
  assert.throws(() => history.change([1,-1],'utf-8'));
  assert.equal(history.overrides[1],'big5');
  for (let i = 1; i <= 50; i++) assert.equal(history.undo(),1);
  assert.equal(history.canUndo,false);
  assert.equal(Object.keys(history.overrides).length,15);
  assert.equal(history.change([16],''),0);
  assert(history.canRedo);
  const blank = picker();
  assert(!blank.canUndo && !blank.canRedo);
  assert.deepEqual(blank.overrides,{});
});

test('all three languages cover every interface label, with the same substitution fields', () => {
  const src = fs.readFileSync(new URL('../src/ui.mjs', import.meta.url), 'utf8');
  const block = src.replace(/\r\n/g, '\n').split('const labels = {\n')[1].split('\n};')[0].trimEnd();
  const list = [...block.matchAll(/^  (\w+): \[(['"])(.*?)\2,\s*(['"])(.*?)\4\],?$/gm)];
  assert.equal(list.length, block.split('\n').length, 'a label was not checked');
  assert(list.length > 60);
  assert.deepEqual(Object.keys(japanese).sort(),list.map(m => m[1]).sort());
  const fields = value => (value.match(/{[a-z]+}/g) || []).sort();
  for (const [, k, , en, , zh] of list) {
    assert.ok(en.trim() && zh.trim() && japanese[k].trim(), k);
    assert.deepEqual(fields(en), fields(zh), k);
    assert.deepEqual(fields(en), fields(japanese[k]), k);
  }
});

function sampleFiles(n, text = 'letter') {
  return stored(Array.from({ length:n }, (_, i) => ({
    raw:Buffer.from('書類/' + i + '.txt'),
    comment:Buffer.from('夏の海'),
    text:text + ' / ' + i
  })));
}

test('many tiny entries reuse a single bounded read and yield identical output to slices', async () => {
  const orig = sampleFiles(800);
  const ranges = [];
  const proxy = {
    size: orig.size,
    slice(start,end) { ranges.push([start,end]); return orig.slice(start,end); }
  };
  const zip = await inspect(proxy);
  assert.equal(ranges.length, 3);
  const opts = {encoding:'utf-8'};
  const buffered = await rewrite(zip, opts).arrayBuffer();
  assert.equal(ranges.length, 3);
  const sliced = await rewrite({...zip,packed:null},opts).arrayBuffer();
  assert.equal(ranges.length, 803);
  assert.deepEqual(Buffer.from(buffered), Buffer.from(sliced));
  const check = await inspect(new Blob([buffered]));
  assert.equal(check.entries.length, 800);
  const e = check.entries[799];
  assert.equal(e.commentText,'夏の海');
  assert.equal(e.name,'書類/799.txt');
  assert.equal(await check.file.slice(e.start,e.end).text(),'letter / 799');
});

test('large entries and short lists avoid the extra memory window', async () => {
  const tiny = await inspect(sampleFiles(127));
  assert.equal(tiny.packed,null);
  const long = await inspect(sampleFiles(130,'x'.repeat(8192)));
  assert.equal(long.packed,null);
  const copy = await inspect(rewrite(long,{encoding:'utf-8'}));
  assert.equal(copy.entries[129].name,'書類/129.txt');
  assert.equal(copy.packed,null);
});

test('buffered entry checks still validate local names and honor cancellation', async () => {
  const orig = sampleFiles(700);
  const bad = new Uint8Array(await orig.arrayBuffer());
  bad[30] ^= 1;
  await assert.rejects(inspect(new Blob([bad])),{code:'mismatch',entry:1});
  const controller = new AbortController();
  let seen = 0;
  await assert.rejects(inspect(orig,{
    signal:controller.signal,
    onProgress(n) { seen = n; controller.abort(); }
  }), {name:'AbortError'});
  assert(seen > 0 && seen < 700);
});
