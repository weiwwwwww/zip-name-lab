import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inspect } from '../src/archive.mjs';
import { collection, stored } from '../src/sample.mjs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const pw = createRequire(import.meta.url)(process.env.PW_CORE || 'playwright-core');
const channel = process.argv[2] || 'chrome';
const webkit = channel === 'webkit';
const external = process.argv.find((s, i) => i > 2 && !s.startsWith('--'));
const app = external ? pathToFileURL(path.resolve(external)).href : new URL('../docs/index.html', import.meta.url).href;
const browser = await (webkit ? pw.webkit.launch() : pw.chromium.launch({channel}));
const batch = await collection().arrayBuffer();

async function check(locale, width) {
  const ctx = await browser.newContext({locale, hasTouch:true, viewport:{width,height:780}, offline:!webkit, acceptDownloads:true});
  try {
    const p = await ctx.newPage();
    const errors = [];
    p.setDefaultTimeout(5500);
    p.on('pageerror', e => errors.push(e.message));
    await p.route(/^https?:/, r => { errors.push('external request'); r.abort(); });
    const fit = async () => assert(await p.evaluate(() => {
      const inView = el => {
        const r = el.getBoundingClientRect();
        return r.left >= -1 && r.right <= innerWidth + 1;
      };
      return document.documentElement.scrollWidth <= innerWidth + 1 &&
        [...document.querySelectorAll('button,input,select,.row,.actions')].every(inView);
    }), 'Do not overflow at ' + width);
    const ready = name => p.waitForFunction(n => document.querySelector('#name').textContent === n, name);
    await p.goto(app);
    await p.click('#larger'); await ready('two-folders.zip');
    assert.equal(await p.locator('.row').count(),32);
    assert.equal(await p.locator('#quick button').getByText('表紙/', {exact:true}).count(),1);
    assert(await p.isDisabled('#undo'));
    await fit();
    if (process.argv.includes('--screenshots') && locale === 'zh-CN' && width > 1000) {
      await p.locator('#board').scrollIntoViewIfNeeded();
      await p.evaluate(() => document.querySelector('#board').scrollIntoView());
      await p.screenshot({path:'assets/folders.png'});
    }
    if (!webkit) {
      const [original] = await Promise.all([p.waitForEvent('download'),p.click('#sample')]);
      assert.deepEqual(fs.readFileSync(await original.path()),Buffer.from(batch));
    }
    await p.fill('#find','nonexistent');
    for (const key of ['#all-left','#all-right','#save']) assert(await p.isDisabled(key));
    await p.click('#unfilter');
    await p.locator('#quick button').getByText('表紙/',{exact:true}).click();
    assert.equal(await p.inputValue('#find'),'表紙/');
    await p.check('#pending');
    await p.click('#next');
    assert.equal(await p.locator('.row').count(),4);
    await p.click('#all-right');
    assert.equal(await p.locator('.row').count(),0);
    assert(await p.isDisabled('#save'));
    await p.click('#undo');
    await p.click('#redo'); await p.click('#remaining-action');
    assert.equal(await p.inputValue('#find'),'');
    assert(await p.isChecked('#pending'));
    assert.match(await p.textContent('#all-left'),/36/);
    await p.click('#all-left');
    assert(await p.isEnabled('#save'));
    await p.click('#unfilter');
    await p.selectOption('#right','utf-8');
    assert.equal(await p.locator('.row').count(),32);
    await p.fill('#find','表紙/'); // still find the chosen reading after changing a column
    assert.equal(await p.locator('.row').count(),32);
    await fit();
    if (!webkit) {
      const [d] = await Promise.all([p.waitForEvent('download'),p.click('#remaining-action')]);
      assert.equal(d.suggestedFilename(),'two-folders-utf8.zip');
      const z = await inspect(new Blob([fs.readFileSync(await d.path())]));
      assert.equal(z.entries.length,72);
      for (const e of z.entries) assert.equal(e.name, (e.id <= 36 ? '资料/春日-' : '表紙/うみ-') +
        String((e.id - 1) % 36 + 1).padStart(2,'0') + '.txt');
    }
    await p.click('#reset');
    assert(await p.isDisabled('#save'));
    await p.click('#undo');
    assert(await p.isEnabled('#save'));
    await p.click('#larger'); await ready('mixed-names.zip');
    assert(await p.isHidden('#filter'));
    assert(await p.isDisabled('#undo'));
    assert(await p.isDisabled('#redo'));
    assert.equal(await p.inputValue('#find'),'');
    const data = await stored([{raw:Buffer.from('one')},{raw:Buffer.from('two')}]).arrayBuffer();
    await p.setInputFiles('#file',{name:'replacement.zip',mimeType:'application/zip',buffer:Buffer.from(data)});
    await ready('replacement.zip');
    assert.equal(await p.locator('.row').count(),2);
    assert.equal(await p.locator('#quick button').count(),0);
    await p.click('#clear');
    assert.equal(await p.locator('.row').count(),0);
    assert.equal(await p.textContent('#quick'),'');
    assert.deepEqual(errors,[]);
    console.log(channel, locale, width, 'all pages, filter, history, reset, replacement OK');
  } finally { await ctx.close(); }
}
try {
  for (const pair of [['zh-CN',1180],['ja-JP',790],['en-US',791],['zh-CN',320],['ja-JP',320],['en-US',360]]) {
    await check(...pair);
  }
} finally { await browser.close(); }
