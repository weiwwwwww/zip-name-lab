// Run with Playwright and a matching browser, e.g. node test/windows-browser.mjs chrome
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { inspect } from '../src/archive.mjs';
import { stored, windowsExample } from '../src/sample.mjs';

const pw=createRequire(import.meta.url)(process.env.PW_CORE || 'playwright-core');
const file=new URL('../docs/index.html',import.meta.url);
const web=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const channel=process.argv[2] || 'chrome';
const live=process.argv.includes('--public');
const base=live ? 'https://weiwwwwww.github.io/zip-name-lab/' : file.href;
const browser=await (channel==='webkit'?pw.webkit.launch():pw.chromium.launch({channel}));
const byteNames=['Trip/15-40 (2).txt','Trip/15-40.txt','Trip/Notes_.txt','Trip/_AUX.txt','Trip/Readme.txt','Trip/README (2).txt'];
const data=async blob=>Buffer.from(await blob.arrayBuffer());
const f=async (name,blob)=>({name,mimeType:'application/zip',buffer:await data(blob)});
const simple=(name,index)=>({raw:Buffer.from(name),flags:0x800,text:'line '+index});
const original=await f('original.zip',windowsExample());
const bulk=await f('album.zip',stored(Array.from({length:70},(_,i)=>simple('Photos/'+(i%2?'Note?':'Note_')+Math.floor(i/2)+'.txt',i))));
const ambiguous=await f('legacy.zip',stored([
  {raw:Uint8Array.from([0x95,0x5c,0x3f,0x2e,0x74,0x78,0x74]),text:'Example'},
  simple('Notes?.txt',1)
]));
const pathError=await f('review.zip',stored([simple('../x.txt',1),simple('file?.txt',2)]));
const results={channel,web,live,layouts:0,downloads:0,languages:[],version:browser.version()};
const faults=[];
async function exercise(lang) {
  const ctx=await browser.newContext({acceptDownloads:true,locale:'en-US',hasTouch:true,viewport:{width:1260,height:1000}});
  const p=await ctx.newPage();
  try {
    const el=s=>p.locator(s);
    const mark=s=>el(s).click();
    p.setDefaultTimeout(9500);
    p.on('pageerror',e=>faults.push(e.message));
    await p.route(/^https?:/,route=>{
      if (live && route.request().url().split('#')[0]===base) return route.continue();
      faults.push('Unexpected HTTP request');
      return route.abort();
    });
    async function get(selector,name) {
      const [d]=await Promise.all([p.waitForEvent('download'),mark(selector)]);
      try {
        assert.equal(d.suggestedFilename(),name);
        const stream=await d.createReadStream(),parts=[];
        for await(const chunk of stream) parts.push(chunk);
        results.downloads++;
        return Buffer.concat(parts);
      } finally { await d.delete(); }
    }
    async function open(entry){
      await el('#file').setInputFiles(entry);
      await p.waitForFunction(name=>document.querySelector('#name').textContent===name,entry.name);
    }
    async function fit(width,preview=false) {
      await p.setViewportSize({width,height:width<800?774:1000});
      const info=await p.evaluate(async()=>{
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const select='button, input, select, .row, .rename-note, #rename, .result-tag, .actions';
        const bad=Array.from(document.querySelectorAll(select)).filter(n=>{
          const b=n.getBoundingClientRect();
          return b.width>0 && (b.left< -1 || b.right>innerWidth+1);
        });
        const button=document.querySelector('#save').getBoundingClientRect();
        return {
          wide:document.documentElement.scrollWidth-innerWidth,
          bad:bad.map(n=>n.id||n.className),
          visible:button.top>=0 && button.bottom<=innerHeight+1 && document.elementFromPoint(button.left+button.width/2,button.top+button.height/2)?.closest('#save')?.id==='save',
        };
      });
      assert.ok(info.wide<=1,lang+' '+width+' overflow '+JSON.stringify(info));
      assert.deepEqual(info.bad,[],lang+' '+width);
      if(preview && width<=790) assert.ok(info.visible,lang+' '+width+' missing mobile action');
      results.layouts++;
    }
    const response=await p.goto(base+'#'+lang+'/windows');
    if(live)assert.equal(createHash('sha256').update(await response.body()).digest('hex'),web);
    await el('#rename.active').waitFor();
    assert.equal(await el('html').getAttribute('lang'),lang==='zh'?'zh-CN':lang);
    assert.equal(await el('.remap').count(),6);
    assert.equal(await el('.changed').count(),4);
    assert.deepEqual(await el('.new-path').allTextContents(),byteNames);
    for(const w of [1280,1100,920,791,790,768,480,390,360,320])await fit(w,true);
    assert.deepEqual(await get('#sample','windows-names.zip'),original.buffer);
    const report=JSON.parse((await get('#name-map','zip-name-changes.json')).toString());
    assert.deepEqual(report.map(r=>r.id),[1,3,4,6]);
    assert.deepEqual(report[0],{id:1,original:'Trip/15:40.txt',name:byteNames[0]});
    const copy=await get('#save','windows-names-windows.zip');
    const zip=await inspect(new Blob([copy]));
    assert.deepEqual(zip.entries.map(e=>e.name),byteNames);
    for(const item of zip.entries)assert.equal(await zip.file.slice(item.start,item.end).text(),'Travel log '+item.id+'\n');
    await mark('#switch-names');
    assert.ok(await el('#save').isDisabled());
    assert.ok(await el('#name-map').isHidden());
    await fit(320);
    await mark('#windows-sample');
    await el('.on').first().waitFor();
    assert.ok(await el('#rename').isHidden());
    await mark('#windows-sample');
    await el('#rename.active').waitFor();
    await open(original);
    assert.ok(await el('#save').isDisabled());
    assert.ok(await el('#windows-sample').isHidden());
    await mark('#switch-names');
    assert.deepEqual(await get('#save','original-windows.zip'),copy);
    await open(bulk);
    assert.ok(await el('#save').isDisabled());
    await mark('#switch-names');
    await fit(375,true);
    await el('#pending').check();
    await el('#next').click();
    assert.equal(await el('.row.changed').count(),3);
    await el('#find').fill('Note?30');
    assert.equal(await el('.row.changed').count(),1);
    await el('#find').fill('Note_30 (2)');
    assert.equal(await el('.row.changed').count(),1);
    const details=JSON.parse((await get('#name-map','zip-name-changes.json')).toString());
    assert.equal(details.length,35);
    const full=await inspect(new Blob([await get('#save','album-windows.zip')]));
    assert.equal(full.entries.length,70);
    assert.equal(full.entries[61].name,'Photos/Note_30 (2).txt');
    await mark('#switch-names');
    assert.equal(await el('#find').inputValue(),'');
    assert.equal(await el('#pending').isChecked(),false);
    await open(ambiguous);
    assert.ok(await el('#rename').isHidden());
    await el('.row select').selectOption('shift_jis');
    await mark('#switch-names');
    assert.equal(await el('.new-path').first().textContent(),'表_.txt');
    await el('#lang').selectOption(lang==='ja'?'zh-CN':'ja');
    assert.ok(await el('#rename.active').isVisible());
    await mark('#switch-names');
    await mark('#undo');
    assert.ok(await el('#rename').isHidden());
    await mark('#redo');
    assert.ok(await el('#switch-names').isVisible());
    await open(pathError);
    assert.ok(await el('#rename').isHidden());
    assert.ok(await el('#save').isDisabled());
    await mark('#clear');
    assert.ok(await el('#board').isHidden());
    assert.equal(await el('#rows').textContent(),'');
    assert.equal(await el('#name').textContent(),'');
    assert.deepEqual(faults,[]);
    results.languages.push(lang);
  } finally {await ctx.close();}
}
try {
  for(const lang of ['en','zh','ja'])await exercise(lang);
  console.log(JSON.stringify(results));
} finally {await browser.close();}
