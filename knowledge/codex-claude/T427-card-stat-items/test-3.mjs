// T427 no-loss check, run 3 (README "Codex review 2"): replays the app itself, old build (d146f4d) vs new build (this patch).
// Usage: node test-3.mjs <all2.json> <priors-even.json> <report.json> <old emit dir> <new emit dir>  env PART=a|b
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const [gamesPath, priorsPath, reportP, oldDir, newDir] = process.argv.slice(2); const PART = process.env.PART; if (PART !== 'a' && PART !== 'b') throw new Error('PART=a or PART=b');
const load = async (dir) => { const m = (p) => import(pathToFileURL(`${dir}/${p}`).href);
  return { ...(await m('app/augmentTree.js')), ...(await m('ai/augmentTreesData.js')), ...(await m('ai/championKits.js')), ...(await m('app/profilePage.js')) }; };
const OLD = await load(oldDir), NEW = await load(newDir);
const { CARD_STAT, CARD_CRIT_FROM, ITEM_BASE } = await import(pathToFileURL(`${newDir}/ai/cardStatData.js`).href);
const { AUGMENT_TREES, CHAMPION_KITS, frontlineCount } = NEW;
const raw = JSON.parse(readFileSync(`${process.env.APPDATA}/LOL_helper/cdragon/default/items.json`, 'utf8')).data.filter((i) => i.id < 10000);
const canon = (n) => ITEM_BASE[n] ?? n;
const BOOTS = /Boots|Greaves|Treads|Steelcaps|Shoes|Swiftness|Lucidity|Symbiotic|Synchronized|Gunmetal|Crimson|Spellslinger|Armored Advance|Chainlaced|Forever Forward/;
const fin = new Map(raw.filter((i) => i.priceTotal >= 2000 && !BOOTS.test(i.name) && i.id !== 4403).map((i) => [i.id, canon(i.name)]));
const aug = JSON.parse(readFileSync(process.env.APPDATA + '/LOL_helper/augments.json', 'utf8')).data.augments;
const nm = new Map(), twins = new Map(), shown = new Map(); for (const a of aug) for (const id of a.ids ?? [a.id]) { nm.set(id, a.enName || a.name); twins.set(id, a.ids ?? [a.id]); shown.set(id, a.id); }
// Codex review 4: the overlay holds the id of the card it shows (augments.json id), not the game's twin id
const core = (l) => [...new Set(l.filter((n) => !BOOTS.test(n)).map(canon))].sort();
const PR = JSON.parse(readFileSync(priorsPath, 'utf8')); const prior = (c) => PR.prior[c] ?? 0.5;
const tf = (g, p) => { const mine = g.players.filter((q) => q !== p && q.win === p.win), foe = g.players.filter((q) => q.win !== p.win); const m = (l) => (l.length ? l.reduce((s, q) => s + prior(q.champion), 0) / l.length : 0.5); const x = m(mine) - m(foe); return PR.cuts.filter((c) => x > c).length; };
// the overlay's call (src/renderer/overlay.ts): buildLine(tree, held), neededItems, adaptItems(line.items, me, foes, need, { champion, held })
const appItems = (A, c, held, foes) => { const tree = A.AUGMENT_TREES[String(c)]; const line = tree && A.buildLine(tree, held); if (!line) return null;
  const kit = A.CHAMPION_KITS.find((k) => k.id === c);
  const need = A.neededItems(held.map((id) => ({ ids: twins.get(id) ?? [id], name: nm.get(id) ?? String(id) })));
  return A.adaptItems(line.items, { damage: kit?.damage ?? 'mixed', frontline: !!kit?.traits.includes('frontline') }, A.enemyCounts(A.CHAMPION_KITS, foes), need, { champion: c, held }).items; };
const cache = new Map();
const sets = (c, held, foes) => { const key = c + '|' + held.join() + '|' + [...foes].sort((a, b) => a - b).join(); if (cache.has(key)) return cache.get(key);
  const o = appItems(OLD, c, held, foes), n = appItems(NEW, c, held, foes); let v = null;
  if (o && n) { const co = core(o), cn = core(n), changed = co.join() !== cn.join(); const bo = (l) => l.filter((x) => BOOTS.test(x)).join(); v = { old: co, neu: cn, changed, bootsOnly: !changed && bo(o) !== bo(n), o, n }; }
  cache.set(key, v); return v; };
const rows = [];
for (const g of JSON.parse(readFileSync(gamesPath, 'utf8'))) { if (g.id % 2 === 0) continue; if ((Math.floor(g.id / 2) % 2 === 0) !== (PART === 'a')) continue;
  for (const p of g.players) { if (!AUGMENT_TREES[String(p.champion)]) continue;
    const have = [...new Set((p.items ?? []).map((i) => fin.get(i % 10000)).filter(Boolean))]; if (have.length < 3) continue;
    const held = [...new Set((p.augments ?? []).map((h) => shown.get(h) ?? h))];
    const foes = g.players.filter((q) => q.win !== p.win).map((q) => q.champion);
    rows.push({ g: g.id, c: p.champion, w: p.win ? 1 : 0, held, have, foes, k: `${p.champion}:${have.length}:${frontlineCount(foes)}:${tf(g, p)}` }); } }
const grp = new Map(); for (const r of rows) (grp.get(r.k) ?? grp.set(r.k, []).get(r.k)).push(r);
let gi = 0; for (const g of grp.values()) { for (const r of g) r.gi = gi; gi++; }
const statCard = (h) => !!(CARD_STAT[String(h)] || CARD_CRIT_FROM[String(h)]);
const matched = []; let eligible = 0, bootsOnly = 0, anyChange = 0;
for (const r of rows) { if (!r.held.some(statCard)) continue; eligible++; const s = sets(r.c, r.held, r.foes); if (s?.bootsOnly) bootsOnly++; if (!s || !s.changed) continue;
  anyChange++; const H = new Set(r.have), hit = (l) => l.filter((n) => H.has(n)).length;
  matched.push({ g: r.g, r, gain: (hit(s.neu) - hit(s.old)) / r.have.length, onOld: hit(s.old) >= 3, onNew: hit(s.neu) >= 3 }); r.held = null; r.foes = null; }
// non-holders: the stat pass must not change their lines (the shared unique check may): counted apart
let otherChanged = 0, otherChecked = 0; const otherEx = []; for (const r of rows) { if (!r.held || r.held.some(statCard)) continue; if (otherChecked >= 20000) break; otherChecked++; const s = sets(r.c, r.held, r.foes); if (s && s.o.join() !== s.n.join()) { otherChanged++; if (otherEx.length < 60) otherEx.push({ c: r.c, held: r.held, enemy: NEW.enemyCounts(CHAMPION_KITS, r.foes), old: s.o, neu: s.n }); } }
writeFileSync(reportP.replace(/\.json$/, '-nonholders.json'), JSON.stringify(otherEx, null, 1));
const stat = (xs, res) => { let g = 0, n = 0, wo = 0, no = 0, wn = 0, nn = 0; for (const x of xs) { const dw = res(x.r); g += x.gain; n++; if (x.onOld) { wo += dw; no++; } if (x.onNew) { wn += dw; nn++; } }
  return { gain: 100 * g / n, winOld: 100 * wo / no, winNew: 100 * wn / nn, winDiff: 100 * (wn / nn - wo / no), nOld: no, nNew: nn }; };
const sw0 = new Float64Array(gi), sn0 = new Float64Array(gi); for (const r of rows) { sw0[r.gi] += r.w; sn0[r.gi]++; }
const s = stat(matched, (r) => (sn0[r.gi] > 1 ? r.w - sw0[r.gi] / sn0[r.gi] : 0));
const byG = new Map(); for (const r of rows) (byG.get(r.g) ?? byG.set(r.g, { rows: [], xs: [] }).get(r.g)).rows.push(r);
for (const x of matched) byG.get(x.g).xs.push(x);
const games = [...byG.values()]; let seed = 12345; const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const bg = [], bw = [], sw = new Float64Array(gi), sn = new Float64Array(gi);
for (let b = 0; b < 400; b++) { sw.fill(0); sn.fill(0); const pick = [];
  for (let i = 0; i < games.length; i++) { const G = games[Math.floor(rnd() * games.length)]; pick.push(G); for (const r of G.rows) { sw[r.gi] += r.w; sn[r.gi]++; } }
  const xs = pick.flatMap((G) => G.xs); const t = stat(xs, (r) => (sn[r.gi] > 1 ? r.w - sw[r.gi] / sn[r.gi] : 0)); bg.push(t.gain); bw.push(t.winDiff); }
bg.sort((a, b) => a - b); bw.sort((a, b) => a - b); const r3 = (v) => +v.toFixed(3);
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 16);
// Codex review 4: one hash over every emitted file the replay can load (tree, win-item, boot and pair data included)
const walk = (d, p = '') => readdirSync(`${d}/${p}`, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d, `${p}${e.name}/`) : e.name.endsWith('.js') ? [`${p}${e.name}`] : [])).sort();
const allHash = (d) => { const h = createHash('sha256'); for (const p of walk(d)) h.update(p).update(readFileSync(`${d}/${p}`)); return h.digest('hex').slice(0, 16); };
const emit = (d) => Object.fromEntries(['app/augmentTree.js', 'app/statItems.js', 'ai/cardStatData.js'].map((p) => { try { return [p, sha(`${d}/${p}`)]; } catch { return [p, null]; } }));
const report = { part: PART, run: 3, emitOld: { ...emit(oldDir), all: allHash(oldDir) }, emitNew: { ...emit(newDir), all: allHash(newDir) }, players: rows.length, eligible, bootsOnly, changedPlayers: matched.length, nonHoldersChecked: otherChecked, nonHoldersChanged: otherChanged,
  itemGain: r3(s.gain), itemCi: [r3(bg[10]), r3(bg[389])], winOld: r3(s.winOld), winNew: r3(s.winNew), winDiff: r3(s.winDiff), winCi: [r3(bw[10]), r3(bw[389])], onOld: s.nOld, onNew: s.nNew, pass: s.winDiff >= -1 };
writeFileSync(reportP, JSON.stringify(report, null, 1)); console.log(JSON.stringify(report));
