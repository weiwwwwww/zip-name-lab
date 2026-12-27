#!/usr/bin/env node
import { openAsBlob } from 'node:fs';
import { open } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { inspect, choices, candidate, plan, rewrite } from './src/archive.mjs';
import { example, windowsExample } from './src/sample.mjs';

const help = `ZipName Lab / Node 22.17+
  node cli.mjs <archive.zip>                           # compare names (JSON lines)
  node cli.mjs --windows-sample --windows             # preview four Windows name changes
  node cli.mjs <archive.zip> --windows -o copy.zip     # use those changes for a copy
  node cli.mjs --sample                               # try two legacy encodings
  node cli.mjs <file> -e gb18030 --pick 2=shift_jis   # preview a mixed archive
  node cli.mjs <file> -e gb18030 -o new.zip           # write a new UTF-8 copy

  -e, --encoding   default for unmarked entries
      --pick       one-based central-directory index=encoding; repeat as needed
  -o, --output     new file only, refuses to overwrite
      --windows    replace incompatible characters and number conflicts after decoding
      --windows-sample  try six UTF-8 entries with Windows name conflicts
      --sample     use the bundled demonstration archive instead of a path
  -h, --help       print this help

  Encodings: ${choices.join(', ')}
  Exit status: 0 success, 1 input or write error, 2 selections need attention.
`;
async function writeNew(file, blob) {
  const fh = await open(file, 'wx');
  try {
    for await (const chunk of blob.stream()) await fh.writeFile(chunk);
    await fh.sync();
  } finally { await fh.close(); }
}
async function run() {
  const { values: v, positionals } = parseArgs({ allowPositionals: true, options: {
    encoding: { type: 'string', short: 'e' }, output: { type: 'string', short: 'o' },
    pick: { type: 'string', multiple: true }, sample: { type: 'boolean' },
    windows: { type: 'boolean' }, 'windows-sample': { type: 'boolean' },
    help: { type: 'boolean', short: 'h' }
  } });
  if (v.help) return process.stdout.write(help);
  if (v.sample && v['windows-sample']) throw Error(help);
  const demo = v.sample ? example : v['windows-sample'] ? windowsExample : null;
  if (positionals.length !== (demo ? 0 : 1)) throw Error(help);
  const archive = await inspect(demo ? demo() : await openAsBlob(positionals[0]));
  const encoding = v.encoding ?? '';
  const overrides = {};
  if (encoding && !choices.includes(encoding)) throw Error('Unknown encoding. See --help.');
  for (const spec of v.pick || []) {
    const parts = /^([1-9]\d*)=([a-z0-9_-]+)$/.exec(spec);
    if (!parts || !choices.includes(parts[2])) throw Error('Use --pick <index>=<encoding>.');
    const entry = archive.entries[Number(parts[1]) - 1];
    if (!entry || entry.locked || Object.hasOwn(overrides, entry.id)) throw Error('Missing, fixed or repeated entry: ' + parts[1]);
    overrides[entry.id] = parts[2];
  }
  const opts = { encoding, overrides, windows: v.windows };
  const { rows, blocked } = plan(archive, opts);
  if (!v.output) {
    for (const { id, name, original, source, issue, locked } of rows) {
      const entry = archive.entries[id - 1];
      const names = locked ? undefined : Object.fromEntries(choices.map(c => [c, candidate(entry, c)]));
      const line = JSON.stringify({ id, name, original, source, issue, candidates: names }) + '\n';
      if (!process.stdout.write(line)) await new Promise(resolve => process.stdout.once('drain', resolve));
    }
  } else if (!blocked) {
    const result = rewrite(archive, opts);
    await writeNew(v.output, result);
    console.error('Created UTF-8 copy (' + result.size + ' bytes, ' + rows.length + ' entries).');
  }
  if (blocked) {
    const first = rows.find(r => r.issue);
    console.error(blocked + ' unresolved. Entry ' + first.id + ': ' + first.issue + '. No file written.');
    process.exitCode = 2;
  }
}
run().catch(e => { console.error(e.message); process.exitCode = 1; });
