import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const cli = fileURLToPath(new URL('../cli.mjs',import.meta.url));
const start = (...args) => spawnSync(process.execPath, [cli, ...args], {encoding:'utf8'});
test('list in JSON lines, selective conversion, refuse to overwrite', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'zip-name-lab-'));
  const file = path.join(dir,'result.zip');
  try {
    const list = start('--sample');
    assert.equal(list.status,2);
    const rows = list.stdout.trim().split('\n').map(s=>JSON.parse(s));
    assert.equal(rows[1].candidates.shift_jis,'表紙/うみ.txt');
    assert.equal(start('--sample','--pick','2=shift_jis','-o',file).status,2);
    assert.equal(fs.existsSync(file),false);
    const made = start('--sample','-e','gb18030','--pick','2=shift_jis','-o',file);
    assert.equal(made.status,0,made.stderr);
    const before = fs.readFileSync(file);
    assert.equal(start(file,'-o',file).status,1);
    assert.deepEqual(fs.readFileSync(file),before);
    assert.equal(start(file).status,0);
  } finally {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(dir);
  }
});

test('Windows CLI preview lists the old names and will not overwrite the copy',()=>{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'zip-name-lab-win-'));
  const out = path.join(dir,'gallery.zip');
  try {
    assert.equal(start('--sample','--windows-sample').status,1);
    assert.equal(start('--windows-sample','-o',out).status,2);
    assert.ok(!fs.existsSync(out));
    const trace = start('--windows-sample','--windows');
    assert.equal(trace.status,0,trace.stderr);
    const lines = trace.stdout.trim().split('\n').map(s=>JSON.parse(s));
    assert.equal(lines[0].original,'Trip/15:40.txt');
    assert.equal(lines[0].name,'Trip/15-40 (2).txt');
    assert.equal(lines.filter(l=>l.original!=null).length,4);
    assert.equal(start('--windows-sample','--windows','-o',out).status,0);
    const contents = fs.readFileSync(out);
    assert.equal(start('--windows-sample','--windows','-o',out).status,1);
    assert.deepEqual(fs.readFileSync(out),contents);
    const list=start(out);
    assert.equal(list.status,0,list.stderr);
    assert.deepEqual(list.stdout.trim().split('\n').map(s=>JSON.parse(s).name),lines.map(l=>l.name));
  } finally {
    if (fs.existsSync(out)) fs.unlinkSync(out);
    fs.rmdirSync(dir);
  }
});
