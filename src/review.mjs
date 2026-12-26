import { preview, choices } from './archive.mjs';

// Cache only the two visible interpretations. Folder shortcuts use decoded names:
// the trailing byte of a Shift_JIS character can itself be 0x5c.
export function compare(zip, code) {
  if (!choices.includes(code)) throw new TypeError('Unknown encoding');
  const folders = new Map();
  const values = zip.entries.map(entry => {
    const v = preview(entry, code);
    if (!entry.locked && !v.issue) {
      const slash = v.name.indexOf('/');
      if (slash > 0 && slash <= 60) {
        const dir = v.name.slice(0, slash + 1);
        folders.set(dir, (folders.get(dir) || 0) + 1);
      }
    }
    return v;
  });
  const shortcuts = [...folders.entries()].filter(([, n]) => n >= 2)
    .sort((x, y) => y[1] - x[1]).slice(0, 3).map(([name]) => name);
  return { code, values, shortcuts };
}

const plain = value => value?.normalize('NFC').toLowerCase();

// Count and apply against exactly the same result set, across all pages.
// A button never silently changes a previous choice, even a disputed one.
export function matching(rows, sides, search = '', pending = false) {
  const query = plain(search.trim());
  const picks = sides.map(() => []);
  const shown = [];
  for (const row of rows) {
    if (pending && !row.issue) continue;
    const k = row.id - 1;
    if (query && !plain(row.name)?.includes(query) &&
        !sides.some(s => plain(s.values[k].name)?.includes(query))) continue;
    shown.push(row);
    if (row.locked || row.issue !== 'choose') continue;
    sides.forEach((side, i) => {
      if (!side.values[k].issue) picks[i].push(row.id);
    });
  }
  return { shown, picks };
}

// A move stores the affected IDs and old codes, never an archive or byte buffer.
// History belongs to one file and is discarded with it.
export function picker(initial = {}) {
  const overrides = { ...initial };
  const past = [], future = [];
  let weight = 0;
  function apply(move, direction) {
    for (const row of move) {
      const id = row[0], value = row[direction];
      if (value) overrides[id] = value;
      else delete overrides[id];
    }
    return move.length;
  }
  function change(ids, code) {
    if (code !== '' && !choices.includes(code)) throw new TypeError('Unknown encoding');
    const move = [];
    for (const id of ids) {
      if (!Number.isSafeInteger(id) || id < 1) throw new TypeError('Bad entry number');
      const old = overrides[id] || '';
      if (old !== code) move.push([id, old, code]);
    }
    if (!move.length) return 0;
    future.length = 0;
    past.push(move);
    weight += move.length;
    while (past.length > 1 && (past.length > 50 || weight > 60000)) {
      weight -= past.shift().length;
    }
    return apply(move, 2);
  }
  function step(redo) {
    const move = (redo ? future : past).pop();
    if (!move) return 0;
    weight += redo ? move.length : -move.length;
    (redo ? past : future).push(move);
    return apply(move, redo ? 2 : 1);
  }
  return {
    overrides, change,
    reset: () => change(Object.keys(overrides).map(Number), ''),
    undo: () => step(false), redo: () => step(true),
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; }
  };
}
