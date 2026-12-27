// Plan all paths before rewriting any ZIP headers. Group by the *original*
// folder spelling so a renamed folder and all its children stay together.
const deviceStem = /^(?:con|prn|aux|nul|conin\$|conout\$|com[1-9¹²³]|lpt[1-9¹²³]) *(\.|$)/i;
const forbidden = /[<>:"|?*]/;
const controls = /[\0-\x1f\x7f\u202a-\u202e\u2066-\u2069]/;
const unusable = part => !part || /^[. ]+$/.test(part) || /^[a-z]:/i.test(part);
const pathParts = s => s.replace(/\/$/, '').split('/');

// Comparison is deliberately conservative. Leave the stored spelling alone
// unless two names would map to the same key.
export const nameKey = s => s.normalize('NFC').toLowerCase().toUpperCase().normalize('NFC');

export function pathProblem(s) {
  if (!s || s.startsWith('/') || controls.test(s) || forbidden.test(s)) return true;
  const parts = pathParts(s);
  return parts.length > 256 || parts.some(part =>
    unusable(part) || part.endsWith('.') || part.endsWith(' ') || deviceStem.test(part));
}

function tidy(part) {
  let end = part.length;
  while (end && (part[end-1] === ' ' || part[end-1] === '.')) end--;
  const fixed = part.slice(0, end).replaceAll(':', '-').replace(/[<>"|?*]/g, '_');
  return deviceStem.test(fixed) ? '_' + fixed : fixed;
}

function chooseSiblings(group) {
  const used = new Set(), next = new Map(), queued = [];
  // Let an intact spelling win over a replacement, even if encountered later.
  // Reserve *all* first choices before assigning any numeric suffix.
  const ranked = group.slice().sort((a, b) => a.priority - b.priority);
  for (const entry of ranked) {
    const k = nameKey(entry.out);
    if (used.has(k)) queued.push(entry);
    else used.add(k);
  }
  for (const entry of queued) {
    const base = entry.out, key = nameKey(base);
    const dot = entry.dir ? -1 : base.lastIndexOf('.');
    const stem = dot > 0 ? base.slice(0, dot) : base;
    const ext = dot > 0 ? base.slice(dot) : '';
    let n = next.get(key) ?? 2, k;
    do {
      entry.out = stem + ' (' + n++ + ')' + ext;
      k = nameKey(entry.out);
    } while (used.has(k));
    next.set(key, n);
    used.add(k);
  }
}

// The caller has already decoded every name. Errors reject the entire plan.
// No guessing an archive root, resolving dot segments or truncating names.
export function windowsNames(rows) {
  const root = { dirs:new Map(), children:[] };
  const leaves = [];
  let count = 0;
  for (const { id, name } of rows) {
    if (!name || name.startsWith('/') || controls.test(name)) return { id, issue:'path' };
    const parts = pathParts(name);
    if (parts.length > 256 || parts.some(unusable)) return { id, issue:'path' };
    if (parts.some(part => part.length > 255)) return { id, issue:'component' };
    let parent = root;
    for (const [index, part] of parts.entries()) {
      const dir = index < parts.length - 1 || name.endsWith('/');
      let child = dir && parent.dirs.get(part);
      if (!child) {
        if (++count > 120000) return { id, issue:'limit' };
        const out = tidy(part);
        const priority = (part === out ? 0 : 2) + (dir ? 0 : 1);
        child = { id, parent, out, priority, dir };
        parent.children.push(child);
        if (dir) {
          child.dirs = new Map();
          child.children = [];
          parent.dirs.set(part, child);
        }
      }
      parent = child;
    }
    // Repeated explicit headers for the same directory have ambiguous metadata.
    if (parent.listed) return { id, issue:'collision' };
    parent.listed = true;
    leaves.push(parent);
  }

  const pending = [root];
  while (pending.length) {
    const folder = pending.pop();
    chooseSiblings(folder.children);
    for (const child of folder.children) {
      if (child.out.length > 255) return { id:child.id, issue:'component' };
      if (child.dir) pending.push(child);
    }
  }
  const names = leaves.map(leaf => {
    const parts = [];
    for (let item = leaf; item !== root; item = item.parent) parts.push(item.out);
    return parts.reverse().join('/') + (leaf.dir ? '/' : '');
  });
  return { names };
}
