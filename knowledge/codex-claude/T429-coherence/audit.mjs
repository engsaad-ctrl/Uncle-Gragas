// T429 coherence audit (owner 2026-12-07 «تناسق الحالية وبعدها بلدات جديدة»): every published build checked by general rules,
// no champion or item names in the rules. Read only: prints counts and examples, changes nothing.
// Usage: node audit.mjs <appRoot with dist> <buildsDir> [--json out.json]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadRules } from '../T423-paper-fixes/rules.mjs';

const [root, dir] = process.argv.slice(2);
const jsonOut = process.argv.includes('--json') ? process.argv[process.argv.indexOf('--json') + 1] : null;
const R = await loadRules(root);
const { CARD_STAT, ITEM_TAGS, ITEM_BASE, CARD_CRIT_FROM } = await import(pathToFileURL(root + '/dist/ai/cardStatData.js'));
const { CARD_KIND, AUGMENT_TREES } = await import(pathToFileURL(root + '/dist/ai/augmentTreesData.js'));
// champions with no mana (the tree's own flag): a mana item is no use to them
const NO_MANA = new Set(Object.entries(AUGMENT_TREES).filter(([, t]) => t.nm).map(([id]) => id));
const { CHAMPION_KITS } = await import(pathToFileURL(root + '/dist/ai/championKits.js'));
const kit = new Map(CHAMPION_KITS.map((k) => [k.id, k]));
const aug = JSON.parse(readFileSync(process.env.APPDATA + '/LOL_helper/augments.json', 'utf8')).data.augments;
const ids = new Map(); for (const a of aug) { const n = a.enName || a.name; ids.set(n, [...(ids.get(n) ?? []), ...(a.ids ?? [a.id])]); }
const base = (n) => ITEM_BASE[n] ?? n;
const tags = (n) => ITEM_TAGS[n] ?? ITEM_TAGS[base(n)] ?? {};
const statRow = (card) => { for (const id of ids.get(card) ?? []) if (CARD_STAT[String(id)]) return CARD_STAT[String(id)]; return null; };
const cardKind = (card) => { for (const id of ids.get(card) ?? []) if (CARD_KIND[String(id)]) return CARD_KIND[String(id)]; return null; };
const AP_SIDE = new Set(['ap', 'tankap']), AD_SIDE = new Set(['ad', 'crit']);

// Rules. Each returns a list of short findings for one build.
const RULES = {
  // 1. game rules (T423, shared code): one per group, Upgrade item, damage side, kind, 5 different items
  game: (b) => R.breaks(b),
  // 2. a core card grows with a stat (its text) that no item or boots of the build gives
  openStat: (b) => {
    const all = [...b.items, b.boots].filter(Boolean);
    const out = [];
    // crit a card makes from AP (a conversion card in the build) counts as given
    const converts = (b.cards ?? []).some((c) => (ids.get(c) ?? []).some((id) => CARD_CRIT_FROM[String(id)]));
    for (const c of b.core ?? []) for (const [s, w] of statRow(c) ?? []) {
      if (w < 0.2 || s === 'mana' || (s === 'crit' && converts)) continue;
      if (!all.some((n) => (tags(n)[s] ?? 0) > 0)) out.push(`${c} grows with ${s} (w ${w.toFixed(2)}), no item gives it`);
    }
    return out;
  },
  // 3. a card of the other damage side in the build (core cards first: they define the build)
  cardSide: (b) => (b.cards ?? []).filter((c) => { const k = cardKind(c); return (k === 'ap' && AD_SIDE.has(b.kind)) || (k === 'ad' && AP_SIDE.has(b.kind)); })
    .map((c) => `${(b.core ?? []).includes(c) ? 'core ' : ''}card ${c} is ${cardKind(c)}, build is ${b.kind}`),
  // 4. owner item rules
  attackItemsNoAttacks: (b, k) => (k && !k.relies.includes('attacks') && !k.relies.includes('on_hit'))
    ? b.items.filter((n) => (tags(n).onhit ?? 0) > 0).map((n) => `${n} is an attack item, the champion does not attack`) : [],
  stackFirst: (b) => { const i = b.items.indexOf('Heartsteel'); return i > 0 ? [`Heartsteel at place ${i + 1}, stacking items go first`] : []; },
  heartsteelBackline: (b, k) => (k && b.items.includes('Heartsteel') && !k.traits.includes('frontline')) ? ['Heartsteel on a champion who is not frontline'] : [],
  // owner rule: a mage (Riot's first role "mage") starts with a mana item. "order": a mana item is in the build but not first.
  mageManaFirst: (b, k, role) => {
    if (role !== 'mage' || NO_MANA.has(String(k?.id)) || !AP_SIDE.has(b.kind) || (tags(b.items[0]).mana ?? 0) > 0) return [];
    const later = b.items.find((n) => (tags(n).mana ?? 0) > 0);
    return [later ? `order: ${later} is in the build at place ${b.items.indexOf(later) + 1}` : `none: no mana item (first ${b.items[0]})`];
  },
};
const summary = JSON.parse(readFileSync(process.env.APPDATA + '/LOL_helper/cdragon/default/champion-summary.json', 'utf8')).data;
const firstRole = new Map(summary.map((c) => [c.id, c.roles?.[0]]));

let n = 0; const hits = Object.fromEntries(Object.keys(RULES).map((r) => [r, []])); const twins = []; const perBuild = [];
for (const f of readdirSync(dir).filter((f) => /^\d+\.json$/.test(f))) {
  const o = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')); const k = kit.get(o.id);
  o.builds.forEach((b, i) => {
    n++; const found = {};
    for (const [r, fn] of Object.entries(RULES)) { const x = fn(b, k, firstRole.get(o.id)); if (x.length) { hits[r].push(`${o.champion} | ${b.name} (${b.kind}): ${x.join('; ')}`); found[r] = x; } }
    for (let j = 0; j < i; j++) if ([...o.builds[j].items].sort().join() === [...b.items].sort().join()) { twins.push(`${o.champion} | ${b.kind} = ${o.builds[j].kind}`); found.twin = [o.builds[j].name]; }
    perBuild.push({ id: o.id, champion: o.champion, build: i, kind: b.kind, found });
  });
}
console.log(`builds ${n}`);
for (const [r, list] of Object.entries(hits)) { console.log(`\n${r}: ${list.length} builds`); for (const x of list.slice(0, 8)) console.log('  ' + x); }
console.log(`\ntwin (same items as another build of the champion): ${twins.length}`); for (const x of twins.slice(0, 8)) console.log('  ' + x);
const any = perBuild.filter((p) => Object.keys(p.found).length).length;
console.log(`\nbuilds with any finding: ${any} of ${n}`);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(perBuild, null, 1));
