// T429 order fixes (owner 2026-12-07 «تناسق الحالية وبعدها بلدات جديدة», then «اكمل العمل»). Order only: no item is added or removed.
// Owner rules (knowledge/قرارات-المالك.md): «كل ساحر يبدأ بغرض مانا سحري»; «Heartsteel والأغراض التي تكبر بالتراكمات تُشترى أولاً».
//   (1) Heartsteel later in the list -> it moves to place 1.
//   (2) else a mage build (audit.mjs's rule: Riot first role "mage", not a no-mana champion, AP-side kind) whose first item gives no
//       mana and which holds a mana item later -> the first such item moves to place 1.
//   Every other item keeps its relative order. Builds with no finding stay byte-equal.
// Writes the builds (out dir) and the app's tree with the same order in each changed line (boots stay first). Checks: every changed line
// holds the same items as before (as a set); the tree's other data and every unchanged line are byte-equal.
// Usage: node order-fix.mjs <appRoot with dist> <buildsDir in> <buildsDir out> <augmentTreesData.ts in> <augmentTreesData.ts out>
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [root, inDir, outDir, treeIn, treeOut] = process.argv.slice(2);
const { ITEM_TAGS, ITEM_BASE } = await import(pathToFileURL(root + '/dist/ai/cardStatData.js'));
const { AUGMENT_TREES } = await import(pathToFileURL(root + '/dist/ai/augmentTreesData.js'));
const NO_MANA = new Set(Object.entries(AUGMENT_TREES).filter(([, t]) => t.nm).map(([id]) => id));
const AP_SIDE = new Set(['ap', 'tankap']);
const tags = (n) => ITEM_TAGS[n] ?? ITEM_TAGS[ITEM_BASE[n] ?? n] ?? {};
const mana = (n) => (tags(n).mana ?? 0) > 0;
const summary = JSON.parse(readFileSync(process.env.APPDATA + '/LOL_helper/cdragon/default/champion-summary.json', 'utf8')).data;
const firstRole = new Map(summary.map((c) => [c.id, c.roles?.[0]]));

const toFront = (items, i) => [items[i], ...items.slice(0, i), ...items.slice(i + 1)];
function reorder(b, champ) {
  const h = b.items.indexOf('Heartsteel');
  if (h > 0) return { items: toFront(b.items, h), why: 'Heartsteel first (stacking item)' };
  if (firstRole.get(champ) === 'mage' && !NO_MANA.has(String(champ)) && AP_SIDE.has(b.kind) && !mana(b.items[0])) {
    const j = b.items.findIndex(mana);
    if (j > 0) return { items: toFront(b.items, j), why: 'mage starts with a mana item' };
  }
  return null;
}

const src = readFileSync(treeIn, 'utf8');
const re = /(export const AUGMENT_TREES: TreeBundle = JSON\.parse\()("(?:[^"\\]|\\.)*")(\);)/;
const m = src.match(re); if (!m) throw new Error('AUGMENT_TREES not found');
const T = JSON.parse(JSON.parse(m[2])); if (JSON.stringify(JSON.stringify(T)) !== m[2]) throw new Error('tree does not round-trip byte-equal');
const before = JSON.parse(JSON.parse(m[2]));
mkdirSync(outDir, { recursive: true });
const log = []; let nHeart = 0, nMage = 0;
for (const f of readdirSync(inDir).filter((f) => /^\d+\.json$/.test(f))) {
  const text = readFileSync(`${inDir}/${f}`, 'utf8'); const o = JSON.parse(text); let changed = false;
  o.builds.forEach((b, i) => {
    const r = reorder(b, o.id); if (!r) return;
    const line = T[String(o.id)]?.lines?.[i]; if (!line) throw new Error(`${o.champion}: no tree line ${i}`);
    const boots = b.boots ? [b.boots] : [];
    if (JSON.stringify(line[2]) !== JSON.stringify([...boots, ...b.items])) throw new Error(`${o.champion} line ${i}: tree line differs from the build`);
    if ([...r.items].sort().join() !== [...b.items].sort().join()) throw new Error('item set changed');
    line[2] = [...boots, ...r.items];
    o.builds[i] = { ...b, items: r.items, orderFix: `T429: ${r.why}; was ${b.items.join(', ')}` };
    changed = true; r.why.startsWith('Heart') ? nHeart++ : nMage++;
    log.push(`${o.champion} | ${b.name} (${b.kind}) [${r.why}]: ${b.items.join(', ')}  ->  ${r.items.join(', ')}`);
  });
  writeFileSync(`${outDir}/${f}`, changed ? JSON.stringify(o, null, 1) : text);
}
// only line item order changed in the tree
for (const [id, t] of Object.entries(T)) {
  const b = before[id];
  const strip = (x) => JSON.stringify({ ...x, lines: (x.lines ?? []).map((l) => [l[0], l[1], [...l[2]].sort()]) });
  if (strip(t) !== strip(b)) throw new Error(`champion ${id}: more than line order changed`);
}
writeFileSync(treeOut, src.replace(re, (_, a, _s, c) => a + JSON.stringify(JSON.stringify(T)) + c));
console.log(log.join('\n'));
console.log(`\nHeartsteel first: ${nHeart}; mage mana first: ${nMage}; builds changed: ${log.length}`);
