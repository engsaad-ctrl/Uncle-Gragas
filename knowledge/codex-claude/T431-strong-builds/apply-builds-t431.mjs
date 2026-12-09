// NEW_NO_LT=1 (run 5, part a): new lines take no line-table holders at all (reached through their own cards only).
// T431 copy of T420 apply-builds.mjs (imports fixed to the T420 folder). One change, found on part a (0-card item match -0.12):
// in the line table a holder tied between an old line and a T431 new line (build.t431 = 'new line') goes to the old lines only, so new
// lines take only players whose items match them strictly better and the old lines keep their players and priors.
// T420: the agents' builds (out-fixed/) become each champion's tree lines. Per champion:
//   lines = builds [name, why, [boots, ...items]]; a[card][2] = the builds holding the card (twin ids too); a card new to the tree gets
//   base 50 and no why; cards in no build keep base and why with no line. after, nm, nc stay.
//   lt (the line table heldLine reads) is rebuilt for the new lines on EVEN ids with line-table.mjs's rule: per holder, the line with the
//   most of its non-boot items finished (ties: split equally); kept for cards with 20+ holders.
// The old hx is dropped (add-direction-weights.mjs rebuilds it on the new lines). LINE_STRENGTH rows no longer match the line count, so the
// app reads none (strongLine = heldLine).
// Codex review (app-codex-review.md) fixes:
//   P1: a name can have several catalogue entries (Eureka 30 and 1030); membership goes to every id of every entry with that name.
//   P2: a card the app reads as one damage kind (cardKind) gets no membership in a line of the other kind (buildKind), except an
//       AD-by-tags card on an AP on-hit line (onHitFits), the same rule as fitOffer's wrong-kind penalty.
//   P2: a holder whose items tie between lines (builds with the same items) is split equally among the tied lines, so no line has 0.
//   P3: holders are counted per twin group (canon = the entry's first id, as DIRECTION_TWIN) and the row is stored once, under that id;
//       the app looks a held twin id up through DIRECTION_TWIN.
// Usage: node apply-builds.mjs <augmentTreesData.ts in (no hx)> <out.ts> <buildsDir> <all2.json> <appRoot with dist>
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [inP, outP, dir, gamesPath, appRoot] = process.argv.slice(2);
const { cardKind, buildKind, onHitFits } = await import(pathToFileURL(appRoot + '/dist/app/augmentTree.js'));
const src = readFileSync(inP, 'utf8'); const m = src.match(/JSON\.parse\((".*?")\);?\r?\n/s);
const T = JSON.parse(JSON.parse(m[1])); if (JSON.stringify(JSON.stringify(T)) !== m[1]) throw new Error('round trip not exact');
const aug = JSON.parse(readFileSync(process.env.APPDATA + '/LOL_helper/augments.json', 'utf8')).data.augments;
const idsOf = new Map(), canon = new Map(); for (const a of aug) { const ids = a.ids ?? [a.id]; const n = a.enName || a.name; idsOf.set(n, [...new Set([...(idsOf.get(n) ?? []), ...ids])]); for (const id of ids) canon.set(id, ids[0]); }
let nOff = 0;
const raw = JSON.parse(readFileSync(`${process.env.APPDATA}/LOL_helper/cdragon/default/items.json`, 'utf8')).data.filter((i) => i.id < 10000);
const BOOTS = /Boots|Greaves|Treads|Steelcaps|Shoes|Swiftness|Lucidity|Symbiotic|Synchronized|Gunmetal|Crimson|Spellslinger|Armored Advance|Chainlaced|Forever Forward/;
const BASE = { Muramana: 'Manamune', "Seraph's Embrace": "Archangel's Staff", Fimbulwinter: "Winter's Approach" };
const fin = new Map(raw.filter((i) => i.priceTotal >= 2000 && !BOOTS.test(i.name)).map((i) => [i.id, BASE[i.name] ?? i.name]));
let nC = 0, nL = 0, nNew = 0;
const NEWL = new Map(); const B = new Map(); for (const f of readdirSync(dir).filter((f) => /^\d+\.json$/.test(f))) { const o = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')); B.set(String(o.id), o.builds); NEWL.set(String(o.id), new Set(o.builds.map((b, i) => (b.t431 === 'new line' ? i : -1)).filter((i) => i >= 0))); }
for (const [c, builds] of B) { const t = T[c]; if (!t || !builds.length) continue; nC++;
  t.lines = builds.map((b) => [b.name, b.why, [...(b.boots ? [b.boots] : []), ...b.items]]); nL += t.lines.length;
  for (const row of Object.values(t.a)) row[2] = [];
  builds.forEach((b, i) => { const items = [...(b.boots ? [b.boots] : []), ...b.items], bk = buildKind(items);
    for (const name of b.cards) for (const id of idsOf.get(name) ?? []) { const ck = cardKind(id);
      if (bk && ck && ck !== bk && !(bk === 'ap' && onHitFits(items, id))) { nOff++; continue; }
      const row = t.a[String(id)] ?? (nNew++, (t.a[String(id)] = [50, '', []])); if (!row[2].includes(i)) row[2].push(i); } });
  delete t.hx; delete t.lt; }
// line table on even ids
const core = (l) => l[2].filter((n) => !BOOTS.test(n)).map((n) => BASE[n] ?? n);
const cnt = new Map(); // champion -> card -> counts per line
for (const g of JSON.parse(readFileSync(gamesPath, 'utf8'))) { if (g.id % 2 === 1) continue; for (const p of g.players) { const c = String(p.champion); if (!B.has(c) || !T[c]) continue; const t = T[c];
  const have = new Set((p.items ?? []).map((i) => fin.get(i % 10000)).filter(Boolean)); if (have.size < 3) continue;
  const sc = t.lines.map((l, i) => (NEWL.get(c)?.has(i) && process.env.NEW_NO_LT === '1' ? -1 : core(l).filter((n) => have.has(n)).length)); const top = Math.max(...sc), tied0 = sc.map((x, i) => (x === top ? i : -1)).filter((i) => i >= 0); const olds = tied0.filter((i) => !NEWL.get(c)?.has(i)), tied = olds.length ? olds : tied0;
  const m2 = cnt.get(c) ?? cnt.set(c, new Map()).get(c);
  // r.n: whole holders (Codex re-review P3: the cutoff never sums fractional tie votes)
  for (const a of new Set(p.augments.map((x) => canon.get(x) ?? x))) { const r = m2.get(a) ?? m2.set(a, Object.assign(new Array(t.lines.length).fill(0), { n: 0 })).get(a); r.n++; for (const i of tied) r[i] += 1 / tied.length; } } }
let nRows = 0;
for (const [c, m2] of cnt) { const t = T[c]; const lt = {};
  for (const [k, r] of m2) { if (r.n < 20) continue; lt[String(k)] = r.map((x) => Math.round(10 * x) / 10); nRows++; }
  t.lt = lt; }
writeFileSync(outP, src.replace(m[1], () => JSON.stringify(JSON.stringify(T))));
const zero = Object.values(T).filter((t) => t.lt && B.has(Object.keys(T).find((k) => T[k] === t))).reduce((s, t) => { const p = new Array(t.lines.length).fill(0); for (const r of Object.values(t.lt)) r.forEach((x, i) => (p[i] += x)); return s + p.filter((x) => x === 0).length; }, 0);
console.log(`champions ${nC}, lines ${nL}, cards new to trees ${nNew}, line-table rows ${nRows}, opposite-kind memberships dropped ${nOff}, lines with no holder ${zero}`);
