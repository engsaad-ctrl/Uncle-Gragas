// T439 stage 1 in the app: card membership of the changed champions' lines, recomputed from the new builds (out/) with apply-builds'
// own rule (T431 apply-builds-t431.mjs lines 38-41: every id of a card name; no membership in a line of the other damage kind, except
// an AD-by-tags card on an AP on-hit line; a card new to the tree gets [50, '', []]). Nothing else in the tree changes: lines, items,
// line table (lt), direction (hx), after, nm, nc stay byte-equal (they depend on items and lines, not on membership).
// Check first: membership recomputed from the published builds (T431 out/) must equal the repo tree for every champion.
// Usage: node patch-membership.mjs <appRoot dist> <augmentTreesData.ts in> <out.ts> <published buildsDir> <new buildsDir>
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [appRoot, inP, outP, pubDir, newDir] = process.argv.slice(2);
const { cardKind, buildKind, onHitFits } = await import(pathToFileURL(appRoot + '/dist/app/augmentTree.js'));
const src = readFileSync(inP, 'utf8'); const m = src.match(/JSON\.parse\((".*?")\);?\r?\n/s);
const T = JSON.parse(JSON.parse(m[1])); if (JSON.stringify(JSON.stringify(T)) !== m[1]) throw new Error('round trip not exact');
const aug = JSON.parse(readFileSync(process.env.APPDATA + '/LOL_helper/augments.json', 'utf8')).data.augments;
const idsOf = new Map(); for (const a of aug) { const ids = a.ids ?? [a.id]; const n = a.enName || a.name; idsOf.set(n, [...new Set([...(idsOf.get(n) ?? []), ...ids])]); }
const read = (dir) => new Map(readdirSync(dir).filter((f) => /^\d+\.json$/.test(f)).map((f) => { const o = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')); return [String(o.id), o.builds]; }));
// Codex review 2 P2: 18 tree lines' items moved after T431 (later item steps); the kind rule reads the tree's own line items when given.
const member = (builds, t) => { const out = new Map(); builds.forEach((b, i) => { const items = t ? t.lines[i][2] : [...(b.boots ? [b.boots] : []), ...b.items], bk = buildKind(items);
  for (const name of b.cards) for (const id of idsOf.get(name) ?? []) { const ck = cardKind(id); if (bk && ck && ck !== bk && !(bk === 'ap' && onHitFits(items, id))) continue;
    const l = out.get(String(id)) ?? out.set(String(id), []).get(String(id)); if (!l.includes(i)) l.push(i); } }); return out; };
const same = (t, mem) => { for (const [id, row] of Object.entries(t.a)) { const want = mem.get(id) ?? []; if (JSON.stringify([...row[2]].sort()) !== JSON.stringify([...want].sort())) return `${id}: tree ${JSON.stringify(row[2])} vs builds ${JSON.stringify(want)}`; }
  for (const id of mem.keys()) if (!t.a[id]) return `${id} missing in tree`; return null; };
const PUB = read(pubDir), NEW = read(newDir); let bad = 0; const badList = [];
for (const [c, builds] of PUB) { const t = T[c]; if (!t) continue; if (t.lines.length !== builds.length) { bad++; badList.push(`${c} line count`); continue; } const d = same(t, member(builds)); if (d) { bad++; badList.push(`${c} ${d}`); } }
console.log('check: champions whose tree membership differs from the published builds:', bad, badList.slice(0, 5).join(' | '));
if (bad && !process.env.ALLOW_DIFF) process.exit(1);
let changed = 0, added = 0, newRows = 0;
for (const [c, builds] of NEW) { const t = T[c]; if (!t) continue; if (JSON.stringify(builds) === JSON.stringify(PUB.get(c))) continue; changed++;
  const mem = member(builds, t); const kindDrift = [...member(builds)].filter(([id, l]) => JSON.stringify(l) !== JSON.stringify(mem.get(id))).length; if (kindDrift) console.log(`champion ${c}: ${kindDrift} cards change membership with the tree's own items`);
  for (const [id, lines] of mem) { const row = t.a[id] ?? (newRows++, (t.a[id] = [50, '', []])); for (const i of lines) if (!row[2].includes(i)) { row[2].push(i); added++; } } }
writeFileSync(outP, src.replace(m[1], () => JSON.stringify(JSON.stringify(T))));
console.log(JSON.stringify({ changedChampions: changed, membershipsAdded: added, newCardRows: newRows }));
