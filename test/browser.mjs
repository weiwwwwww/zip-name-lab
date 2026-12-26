// Optional browser test: supply playwright-core and the desired browser.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inspect } from '../src/archive.mjs';
import { example, stored } from '../src/sample.mjs';
const pw = createRequire(import.meta.url)(process.env.PW_CORE || 'playwright-core');
const channel = process.argv[2] || 'chrome';
const webkit = channel === 'webkit';
const browser = await (webkit ? pw.webkit.launch() : pw.chromium.launch({ channel }));
const pageURL = new URL('../docs/index.html', import.meta.url).href;
async function exercise(locale, width) {
  const ctx = await browser.newContext({ locale, hasTouch: true, offline: !webkit, viewport: { width, height: 835 }, acceptDownloads: true });
  const p = await ctx.newPage(), errors = [];
  const zh = locale.startsWith('zh'), ja = locale.startsWith('ja');
  p.setDefaultTimeout(7000);
  await p.route(/^https?:/, r => { errors.push('outside request'); r.abort(); });
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(pageURL);
  await p.waitForSelector('.row');
  assert.equal(await p.locator('.row').count(), 3);
  assert.equal(await p.isEnabled('#save'), true);
  assert.equal(await p.locator('html').getAttribute('lang'), zh ? 'zh-CN' : ja ? 'ja' : 'en');
  const snap = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 &&
    [...document.querySelectorAll('button,select')].every(el => el.getBoundingClientRect().right <= innerWidth + 1));
  assert(await snap());
  if (process.argv.includes('--screenshots') && width >= 1000) {
    fs.mkdirSync('assets', {recursive:true});
    await p.screenshot({ path: 'assets/preview-' + (zh ? 'zh' : ja ? 'ja' : 'en') + '.png', fullPage: true });
  }
  if (!webkit) {
    const [demo] = await Promise.all([p.waitForEvent('download'), p.click('#sample')]);
    assert.deepEqual(fs.readFileSync(await demo.path()), Buffer.from(await example().arrayBuffer()));
  }
  await p.click('#reset');
  assert(await p.isDisabled('#save'));
  const first = p.locator('[data-entry="1"]');
  await first.locator('[data-encoding=gb18030]').click();
  await p.selectOption('#lang', zh ? 'ja' : ja ? 'en' : 'zh-CN');
  assert.equal(await first.locator('.on').count(),1);
  await p.click('[data-entry="2"] [data-encoding=shift_jis]');
  await p.selectOption('#left','big5');
  assert.match(await first.innerText(),/春日清单/);
  if (!webkit) {
    const [dl] = await Promise.all([p.waitForEvent('download'),p.click('#save')]);
    assert.equal(dl.suggestedFilename(),'mixed-names-utf8.zip');
    const z = await inspect(new Blob([fs.readFileSync(await dl.path())]));
    assert.deepEqual(z.entries.map(e=>e.name),['资料/春日清单.txt','表紙/うみ.txt','Read me.txt']);
  }
  const load = async (blob, name) => {
    await p.setInputFiles('#file', { name, mimeType:'application/zip',buffer:Buffer.from(await blob.arrayBuffer()) });
    await p.waitForFunction(n => document.querySelector('#name').innerText === n, name);
  };
  await load(example(), 'fresh.zip');
  assert(await p.isDisabled('#save'));
  await p.click('#all-right');
  await p.selectOption('[data-entry="1"] select','gb18030');
  assert(await p.isEnabled('#save'));
  await load(stored([{raw:Buffer.from('SUN')},{raw:Buffer.from('sun')}]),'collision.zip');
  assert.equal(await p.locator('.why').count(),2);
  assert(await p.isDisabled('#save'));
  await load(stored(Array.from({length:70},(_,i)=>({raw:Buffer.from('dir/'+i+'.txt')}))), 'many.zip');
  assert.equal(await p.locator('.row').count(),32);
  await p.click('#next');assert.equal(await p.locator('.row').first().getAttribute('data-entry'),'33');
  await p.fill('#find','69.txt');assert.equal(await p.locator('.row').count(),1);
  await load(stored([{raw:Buffer.from('abc'+('long'.repeat(300))+'.txt')}]),'long'.repeat(36)+'.zip');
  assert(await snap());
  await p.setInputFiles('#file',{name:'bad.zip',mimeType:'application/zip',buffer:Buffer.from('invalid')});
  await p.waitForSelector('#error');
  assert(await p.isHidden('#board'));
  await load(example(),'another.zip');
  await p.click('#clear');
  assert.equal(await p.locator('.row').count(),0);
  assert.equal(await p.locator('#name').textContent(),'');
  await p.click('#progress button');await p.waitForSelector('.row');
  assert.deepEqual(errors,[]);
  console.log(channel, locale, width, webkit ? 'controls checked; downloads skipped' : 'controls & both downloads checked');
  await ctx.close();
}
try {
  for (const [locale,width] of [['en-US',1280], ['zh-CN',1180], ['ja-JP',1180], ['en-US',320], ['zh-CN',390], ['ja-JP',320]]) await exercise(locale,width);
} finally { await browser.close(); }
