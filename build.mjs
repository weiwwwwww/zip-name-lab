import fs from 'node:fs';
import assert from 'node:assert/strict';
const read = f => fs.readFileSync(new URL('./src/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const script = ['portable.mjs', 'archive.mjs', 'sample.mjs', 'review.mjs', 'ja.mjs', 'ui.mjs'].map(name =>
  read(name).replace(/^import .*;$/gm, '').replace(/^export /gm, '')
).join('\n');
const code = "(() => {\n'use strict';\n" + script + "\n})();";
new Function(code);
assert(!/<\/script|\b(fetch|WebSocket|XMLHttpRequest|sendBeacon|eval)\s*\(/i.test(code));
const html = read('page.html').replace('/*APP_STYLE*/', () => read('style.css'))
 .replace('/*APP_SCRIPT*/', () => code);
assert(!/\/\*APP_|<script[^>]+src|https?:\/\/(?!github\.com\/weiwwwwww\/zip-name-lab)/.test(html));
const out = new URL('./docs/', import.meta.url);
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(new URL('index.html', out), html);
fs.writeFileSync(new URL('.nojekyll', out), '');
console.log('docs/index.html · ' + Buffer.byteLength(html) + ' bytes');
