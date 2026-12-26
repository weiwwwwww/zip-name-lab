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
