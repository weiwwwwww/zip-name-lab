import { crc32 } from './archive.mjs';

// Tiny stored ZIPs for the demo and conformance tests. No external assets.
const u = new TextEncoder();
const chars = s => Uint8Array.from(s.match(/../g), x => parseInt(x, 16));
export function example() {
  return stored([
    { raw: chars('d7cac1cf2fb4bac8d5c7e5b5a52e747874'), text: '春日清单\n茶叶\n水果\n' },
    { raw: chars('955c8e862f82a482dd2e747874'), text: '海と空。\n' },
    { raw: u.encode('Read me.txt'), text: 'ZipName Lab | Two text files from two different locales.\n' }
  ]);
}
// More than one page per folder for testing a filtered batch.
export function collection() {
  const prefixes = [chars('d7cac1cf2fb4bac8d5'), chars('955c8e862f82a482dd')];
  return stored(Array.from({ length: 72 }, (_, i) => {
    const suffix = '-' + String(i % 36 + 1).padStart(2, '0') + '.txt';
    return {
      raw: Uint8Array.from([...prefixes[i < 36 ? 0 : 1], ...u.encode(suffix)]),
      text: 'Example file ' + (i + 1) + '\n'
    };
  }));
}

// All paths here are already decoded. 15-40.txt must keep its spelling.
export function windowsExample() {
  return stored(['Trip/15:40.txt', 'Trip/15-40.txt', 'Trip/Notes?.txt',
    'Trip/AUX.txt', 'Trip/Readme.txt', 'Trip/README.txt'].map((path, i) =>
      ({ raw:u.encode(path), text:'Travel log ' + (i+1) + '\n', flags:0x800 })));
}

export function stored(records, tail = new Uint8Array()) {
  const local = [], central = [];
  let pos = 0, size = 0;
  for (const { raw, text = 'Example', flags = 0, extra = new Uint8Array(), comment = new Uint8Array() } of records) {
    const data = u.encode(text);
    const l = new Uint8Array(30), h = new Uint8Array(46);
    const a = new DataView(l.buffer), b = new DataView(h.buffer);
    a.setUint32(0, 0x04034b50, true); a.setUint16(4, 20, true);
    a.setUint16(6, flags, true); a.setUint16(12, 0x5821, true);
    a.setUint32(14, crc32(data), true);
    a.setUint32(18, data.length, true); a.setUint32(22, data.length, true);
    a.setUint16(26, raw.length, true); a.setUint16(28, extra.length, true);
    b.setUint32(0, 0x02014b50, true); b.setUint16(4, 20, true);
    h.set(l.subarray(4, 30), 6);
    b.setUint16(32, comment.length, true); b.setUint32(42, pos, true);
    local.push(l, raw, extra, data); central.push(h, raw, extra, comment);
    pos += 30 + raw.length + extra.length + data.length;
    size += 46 + raw.length + extra.length + comment.length;
  }
  const end = new Uint8Array(22), d = new DataView(end.buffer);
  d.setUint32(0, 0x06054b50, true);
  d.setUint16(8, records.length, true); d.setUint16(10, records.length, true);
  d.setUint32(12, size, true); d.setUint32(16, pos, true); d.setUint16(20, tail.length, true);
  return new Blob([...local, ...central, end, tail], { type: 'application/zip' });
}
