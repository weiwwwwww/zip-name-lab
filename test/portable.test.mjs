import test from 'node:test';
import assert from 'node:assert/strict';
import { inspect, plan, rewrite } from '../src/archive.mjs';
import { windowsNames, nameKey } from '../src/portable.mjs';
import { stored, windowsExample } from '../src/sample.mjs';

const bytes = s => new TextEncoder().encode(s);
const record = (s,i) => ({raw:bytes(s),flags:0x800,text:s.endsWith('/')?'':'item '+i,comment:bytes('Note '+i)});
const win = { windows:true };
const array = async b => new Uint8Array(await b.arrayBuffer());
async function check(names, expected) {
  const input = await inspect(stored(names.map(record)));
  const output = rewrite(input,win), zipped = await inspect(output);
  const p = plan(input,win);
  assert.equal(p.blocked,0);
  assert.deepEqual(p.rows.map(r=>r.name),expected);
  assert.deepEqual(zipped.entries.map(e=>e.name),expected);
  assert.deepEqual(input.entries.map(e=>e.name),names);
  assert.equal(plan(zipped).blocked,0);
  assert.ok(plan(zipped,win).rows.every(r=>r.original===undefined));
  assert.deepEqual(await array(rewrite(zipped,win)),await array(output));
  for (let i=0; i<names.length; i++) {
    const a = input.entries[i], b = zipped.entries[i];
    assert.equal(b.commentText,a.commentText);
    assert.deepEqual(await array(input.file.slice(a.start,a.end)),await array(output.slice(b.start,b.end)));
    assert.equal(p.rows[i].original,names[i]===expected[i]?undefined:names[i]);
  }
}

test('six-file sample needs an explicit choice. All six bodies survive',async()=>{
  const original=await inspect(windowsExample());
  assert.ok(plan(original).blocked);
  for (const mode of [undefined,false,'true',1]) assert.throws(()=>rewrite(original,{windows:mode}),{code:'path'});
  const chosen=plan(original,win);
  assert.equal(chosen.blocked,0);
  assert.equal(chosen.rows.filter(r=>r.original).length,4);
  const output=await inspect(rewrite(original,win));
  assert.deepEqual(output.entries.map(e=>e.name),[
    'Trip/15-40 (2).txt','Trip/15-40.txt','Trip/Notes_.txt','Trip/_AUX.txt','Trip/Readme.txt','Trip/README (2).txt'
  ]);
  for (const e of output.entries)
    assert.equal(await output.file.slice(e.start,e.end).text(),'Travel log '+e.id+'\n');
});

test('reserve existing numeric suffixes, hidden names and extensions',async()=>{
  await check(['qq:30.txt','qq-30 (2).txt','qq-30.txt','QQ-30.TXT','a.b.c','a.b.c','.env','.ENV'],
    ['qq-30 (4).txt','qq-30 (2).txt','qq-30.txt','QQ-30 (3).TXT','a.b.c','a.b (2).c','.env','.ENV (2)']);
});

test('avoid device names with extensions, special characters and trailing dots or spaces',async()=>{
  await check(['nUL..log','PRN','CoM¹.1','lpt².x','Con .doc','AUX. ','a<>|*?"b  .','CONIN$','COM0.x','hello/ file name.txt'],
    ['_nUL..log','_PRN','_CoM¹.1','_lpt².x','_Con .doc','_AUX','a______b','_CONIN$','COM0.x','hello/ file name.txt']);
});

test('keep an implicit folder together even if its header comes last',async()=>{
  await check(['log?/a.txt','log_/a.txt','log?/Sub/b.txt','LOG_/c.txt','log?/','log_','log_/','log?/Sub/','log?/Sub'],
    // The already usable file name log_ gets a suffix before the altered folder log?.
    ['log_ (4)/a.txt','log_/a.txt','log_ (4)/Sub/b.txt','LOG_ (2)/c.txt','log_ (4)/','log_ (3)','log_/','log_ (4)/Sub/','log_ (4)/Sub (2)']);
});

test('canonical aliases, case variants and duplicate filenames still get distinct paths',async()=>{
  await check(['café/猫','cafe\u0301/猫','cafe\u0301/犬','café/猫','ß','ẞ','ss','σ.txt','ς.TXT'],
    ['café/猫','cafe\u0301 (2)/猫','cafe\u0301 (2)/犬','café/猫 (2)','ß','ẞ (2)','ss (3)','σ.txt','ς (2).TXT']);
});

test('never replace an unknown encoding with a suggested name',async()=>{
  const name=Uint8Array.from([0x95,0x5c,0x3f,0x2e,0x74,0x78,0x74]);
  const z=await inspect(stored([{raw:name},record('file?.txt',2)]));
  assert.equal(plan(z,win).rows[0].issue,'choose');
  assert.throws(()=>rewrite(z,win),{code:'choose'});
  assert.throws(()=>rewrite(z,{...win,encoding:'utf-8'}),{code:'decode'});
  const out=await inspect(rewrite(z,{...win,overrides:{1:'shift_jis'}}));
  assert.deepEqual(out.entries.map(e=>e.name),['表_.txt','file_.txt']);
});

test('no structural path repairs, hidden control characters or duplicate directory headers',async()=>{
  for (const path of ['../photo','./ok','a/.. /file','/file','x:y','C:/photo','folder/D:photo','a//b','m\\..\\c',
     'bad\u0001name','b\u202e.txt','a/\u2066','   /a','x/...','a/'.repeat(257)+'b',' \\.\\c']) {
    const z=await inspect(stored([record(path,0)]));
    assert.throws(()=>rewrite(z,win),{code:'path'},JSON.stringify(path));
  }
  const z=await inspect(stored(['x/','x/'].map(record)));
  assert.throws(()=>rewrite(z,win),{code:'collision'});
});

test('reject oversize components instead of truncating names',async()=>{
  const base='a'.repeat(251)+'.png';
  const z=await inspect(stored([base,base].map(record)));
  assert.ok(plan(z,win).blocked);
  assert.throws(()=>rewrite(z,win));
  assert.equal(windowsNames([{id:1,name:'a'.repeat(256)+' /file.txt'}]).issue,'component');
});

test('thousands of occupied suffixes and repeated entries stay deterministic',()=>{
  const names=[];
  for(let i=0;i<5000;i++) names.push({id:i+1,name:'image?.txt'});
  for(let i=0;i<5000;i++) names.push({id:5001+i,name:'image_ ('+(i+2)+').txt'});
  const out=windowsNames(names).names;
  assert.equal(new Set(out.map(nameKey)).size,names.length);
  assert.equal(out[1],'image_ (5002).txt');
  assert.equal(out[5000],'image_ (2).txt');
  assert.equal(out[4999],'image_ (10000).txt');
  assert.deepEqual(windowsNames(out.map((name,i)=>({id:i+1,name}))).names,out);
});

test('generated folder trees preserve parent relationships, ordering and body bytes',async()=>{
  let state=41017;
  const pick=items=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return items[state%items.length];
  };
  const dirs=['Cat','CAT','犬','東京?','東京_','café','cafe\u0301','Nul','_Nul','folder.','folder','Hi...','photo (2)'];
  const tails=['abc?.jpg','ABC_.jpg','AUX.mp4','_AUX.MP4','15:45.log','15-45.log','15-45 (2).log','🐈.txt','Café.vtt','Cafe\u0301.vtt'];
  for (let round=0;round<16;round++) {
    const names=Array.from({length:120},()=>[pick(dirs),pick(dirs),pick(tails)].join('/'));
    const source=await inspect(stored(names.map(record)));
    const a=plan(source,win);
    assert.equal(a.blocked,0);
    const folders=new Map(), files=new Set();
    for(const [i,r] of a.rows.entries()){
      const original=names[i].split('/'), actual=r.name.split('/');
      assert.equal(actual.length,original.length);
      assert.ok(!/[<>:"|?*]/.test(r.name));
      for(let n=1;n<actual.length;n++){
        const raw=original.slice(0,n).join('/');
        const mapped=actual.slice(0,n).join('/');
        if(folders.has(raw)) assert.equal(folders.get(raw),mapped);
        folders.set(raw,mapped);
      }
      const key=r.name.normalize('NFC').toUpperCase();
      assert.ok(!files.has(key));
      files.add(key);
    }
    assert.equal(folders.size,new Set([...folders.values()].map(s=>s.normalize('NFC').toUpperCase())).size);
    const checked=await inspect(rewrite(source,win));
    assert.deepEqual(checked.entries.map(e=>e.name),a.rows.map(r=>r.name));
    for(const [i,e] of checked.entries.entries())assert.equal(await checked.file.slice(e.start,e.end).text(),'item '+i);
  }
});
