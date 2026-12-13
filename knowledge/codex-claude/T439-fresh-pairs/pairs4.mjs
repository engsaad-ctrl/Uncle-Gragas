// T431 (RESULTS.md, declared first). MODE=find: candidate card pairs on EVEN ids -> <out>/candidates.json.
// MODE=test PART=a|b: candidates (file given) tested on odd ids -> report.
// Usage: node pairs.mjs <appRoot dist> <all2.json> <priors-even.json> <published buildsDir> <candidates.json> <report.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [root, gamesPath, priorsPath, buildsDir, candP, reportP] = process.argv.slice(2);
const MODE = process.env.MODE, PART = process.env.PART;
if (MODE !== 'find' && !(MODE === 'test' && (PART === 'a' || PART === 'b'))) throw new Error('MODE=find or MODE=test PART=a|b');
const { frontlineCount } = await import(pathToFileURL(root + '/dist/app/profilePage.js'));
const { CARD_KIND } = await import(pathToFileURL(root + '/dist/ai/augmentTreesData.js'));
const MECH = JSON.parse(readFileSync('D:/UncleGragas/code/knowledge/tree-improve-2026-12-05/card-mechanics.json', 'utf8'));
const raw = JSON.parse(readFileSync(`${process.env.APPDATA}/LOL_helper/cdragon/default/items.json`, 'utf8')).data.filter((i) => i.id < 10000);
const BOOTS = /Boots|Greaves|Treads|Steelcaps|Shoes|Swiftness|Lucidity|Symbiotic|Synchronized|Gunmetal|Crimson|Spellslinger|Armored Advance|Chainlaced|Forever Forward/;
const BASE = { Muramana: 'Manamune', "Seraph's Embrace": "Archangel's Staff", Fimbulwinter: "Winter's Approach" };
const fin = new Map(raw.filter((i) => i.priceTotal >= 2000 && !BOOTS.test(i.name) && i.id !== 4403).map((i) => [i.id, BASE[i.name] ?? i.name]));
const aug = JSON.parse(readFileSync(process.env.APPDATA + '/LOL_helper/augments.json', 'utf8')).data.augments;
const canon = new Map(), nameOf = new Map(), idsByName = new Map(), allIds = new Map();
for (const a of aug) { const ids = a.ids ?? [a.id], n = a.enName || a.name; for (const id of ids) canon.set(id, ids[0]); nameOf.set(ids[0], n);
  idsByName.set(n, [...new Set([...(idsByName.get(n) ?? []), ids[0]])]); allIds.set(ids[0], ids); }
const kindOfCard = (c) => { for (const id of allIds.get(c) ?? [c]) if (CARD_KIND[String(id)]) return CARD_KIND[String(id)]; return null; };
const LINK = new Set(['ult', 'crit_chance', 'on_hit', 'resists', 'heal', 'ability_haste', 'shield', 'abilities', 'dash', 'gold_items', 'size',
  'attack_speed', 'ap', 'basic_attacks', 'omnivamp', 'ad', 'health']);
const linkOf = (x, y) => { const a = MECH[nameOf.get(x)], b = MECH[nameOf.get(y)]; if (!a || !b) return null;
  const A = new Set([...a.gives, ...a.uses].filter((t) => LINK.has(t))), B = [...b.gives, ...b.uses].filter((t) => LINK.has(t));
  const same = B.find((t) => A.has(t)); if (same) return `both ${same}`;
  const f1 = a.gives.find((t) => LINK.has(t) && b.uses.includes(t)); if (f1) return `${nameOf.get(x)} gives ${f1}`;
  const f2 = b.gives.find((t) => LINK.has(t) && a.uses.includes(t)); if (f2) return `${nameOf.get(y)} gives ${f2}`;
  // T439 rule (Codex 12-12): directed links for themes outside LINK (EXTRA_LINK=dot,move_speed)
  for (const t of (process.env.EXTRA_LINK ?? '').split(',').filter(Boolean)) { if (a.gives.includes(t) && b.uses.includes(t)) return `${nameOf.get(x)} gives ${t} (T439)`;
    if (b.gives.includes(t) && a.uses.includes(t)) return `${nameOf.get(y)} gives ${t} (T439)`; }
  return null; };
// published builds: champion -> [Set of canonical ids]
const BUILDS = new Map(); for (const f of readdirSync(buildsDir).filter((f) => /^\d+\.json$/.test(f))) { const o = JSON.parse(readFileSync(`${buildsDir}/${f}`, 'utf8'));
  BUILDS.set(o.id, o.builds.map((b) => new Set(b.cards.flatMap((n) => idsByName.get(n) ?? [])))); }
const PR = JSON.parse(readFileSync(priorsPath, 'utf8')); const prior = (c) => PR.prior[c] ?? 0.5;
const tf = (g, p) => { const mine = g.players.filter((q) => q !== p && q.win === p.win), foe = g.players.filter((q) => q.win !== p.win); const m = (l) => (l.length ? l.reduce((s, q) => s + prior(q.champion), 0) / l.length : 0.5); const x = m(mine) - m(foe); return PR.cuts.filter((c) => x > c).length; };
// 2026-12-12 fresh split: find on games collected before part d (s 0-4); test only on part d + MSI NA (s 5-6), never used before; part a = even id.
const inSplit = (g) => (MODE === 'find' ? g.s <= 4 : g.s >= 5 && (g.id % 2 === 0) === (PART === 'a'));
const rows = [];
for (const g of JSON.parse(readFileSync(gamesPath, 'utf8'))) { if (!inSplit(g)) continue;
  for (const p of g.players) { if (!BUILDS.has(p.champion)) continue;
    const have = new Set((p.items ?? []).map((i) => fin.get(i % 10000)).filter(Boolean)); if (have.size < 3) continue;
    const foes = g.players.filter((q) => q.win !== p.win).map((q) => q.champion);
    rows.push({ g: g.id, c: p.champion, w: p.win ? 1 : 0, cards: [...new Set((p.augments ?? []).map((x) => canon.get(x) ?? x))], k: `${p.champion}:${have.size}:${frontlineCount(foes)}:${tf(g, p)}` }); } }
const grp = new Map(); for (const r of rows) (grp.get(r.k) ?? grp.set(r.k, []).get(r.k)).push(r);
let gi = 0; for (const g of grp.values()) { const m = g.reduce((s, r) => s + r.w, 0) / g.length; for (const r of g) { r.dw = g.length > 1 ? r.w - m : 0; r.gi = gi; } gi++; }
const holdsBuild = (r) => BUILDS.get(r.c).some((s) => r.cards.filter((id) => s.has(id)).length >= 2);
const r2 = (v) => +v.toFixed(2);

if (MODE === 'find') {
  const P = new Map(), E = new Map(); // champion -> pair key -> [n, sum]; champion -> [n, sum] existing-build holders
  for (const r of rows) { const e = E.get(r.c) ?? E.set(r.c, [0, 0]).get(r.c); if (holdsBuild(r)) { e[0]++; e[1] += r.dw; }
    const m = P.get(r.c) ?? P.set(r.c, new Map()).get(r.c); const cs = [...r.cards].sort((a, b) => a - b);
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) { const k = `${cs[i]},${cs[j]}`; const s = m.get(k) ?? m.set(k, [0, 0]).get(k); s[0]++; s[1] += r.dw; } }
  const NEAR = []; const out = [], seen = { pairs: 0, n: 0, win: 0, logic: 0, kind: 0, isNew: 0, stronger: 0 };
  for (const [c, m] of P) { const [en, es] = E.get(c) ?? [0, 0], base = 100 * es / Math.max(en, 1); const list = [];
    for (const [k, [n, s]] of m) { seen.pairs++; const win = 100 * s / (n + 50); const [x, y] = k.split(',').map(Number);
      const miss = (why) => { if (process.env.NEARMISS && n >= 30 && win >= 4 && !BUILDS.get(c).some((b) => b.has(x) && b.has(y))) NEAR.push({ c, cards: [x, y], names: [nameOf.get(x), nameOf.get(y)], n, win: r2(win), existing: r2(base), why }); };
      if (n < 60) { miss('holders 30-59'); continue; } seen.n++; if (win < 4) continue; seen.win++;
      const link = linkOf(x, y); if (!link) { miss('no shared theme'); continue; } seen.logic++;
      const kx = kindOfCard(x), ky = kindOfCard(y); if ((kx === 'ap' && ky === 'ad') || (kx === 'ad' && ky === 'ap')) { miss('AP card + AD card'); continue; } seen.kind++;
      if (BUILDS.get(c).some((b) => b.has(x) && b.has(y))) continue; seen.isNew++;
      if (win <= base) continue; seen.stronger++;
      list.push({ c, cards: [x, y], names: [nameOf.get(x), nameOf.get(y)], n, win: r2(win), raw: r2(100 * s / n), link, existing: r2(base), existingN: en }); }
    list.sort((a, b) => b.win - a.win); const pick = [];
    const CAP = Number(process.env.CAP ?? 2); // T439 rule (Codex 12-12): up to CAP pairs, the ones past 2 need 100+ holders
    for (const x of list) { if (pick.length < 2 && pick.every((p) => p.cards.filter((id) => x.cards.includes(id)).length <= 1)) pick.push(x); else if (pick.length < CAP && x.n >= 100) pick.push(x); else if (process.env.NEARMISS) NEAR.push({ ...x, why: 'over the 2-per-champion cap or shares a card' }); }
    out.push(...pick); }
  writeFileSync(candP, JSON.stringify(out, null, 1)); if (process.env.NEARMISS) writeFileSync(process.env.NEARMISS, JSON.stringify(NEAR.sort((a, b) => b.win - a.win), null, 1));
  console.log(JSON.stringify({ rows: rows.length, steps: seen, candidates: out.length, champions: new Set(out.map((x) => x.c)).size }));
} else {
  const C = JSON.parse(readFileSync(candP, 'utf8')); const byC = new Map(); for (const x of C) (byC.get(x.c) ?? byC.set(x.c, []).get(x.c)).push(x);
  const holds = (r, x) => x.cards.every((id) => r.cards.includes(id));
  // T439 (Codex P2): one = holds exactly one card of some candidate pair of the champion and no full candidate pair.
  const xs = []; for (const r of rows) { const cs = byC.get(r.c); if (!cs) continue; const cand = cs.filter((x) => holds(r, x));
    xs.push({ r, cand, ex: holdsBuild(r), one: !cand.length && cs.some((x) => x.cards.filter((id) => r.cards.includes(id)).length === 1) }); }
  // Codex review P3: per-pair rows keyed by champion + canonical ids (names only for display).
  // Codex review P2 (robustness, added after part b was seen): within-champion gap (each champion's candidate minus existing mean,
  // weighted by its candidate holders) and an existing side without candidate holders (no player on both sides).
  const stat = (list, dwOf) => { let cn = 0, cs = 0, en = 0, es = 0, xn = 0, xsum = 0, on = 0, os = 0; const per = new Map(), pc = new Map();
    for (const x of list) { const d = dwOf(x), c0 = x.r.c, q = pc.get(c0) ?? pc.set(c0, { cn: 0, cs: 0, en: 0, es: 0 }).get(c0);
      if (x.cand.length) { cn++; cs += d; q.cn++; q.cs += d; for (const c of x.cand) { const k = `${c.c}|${c.cards.join(',')}`; const s = per.get(k) ?? per.set(k, [0, 0, c]).get(k); s[0]++; s[1] += d; } }
      if (x.ex) { en++; es += d; q.en++; q.es += d; if (!x.cand.length) { xn++; xsum += d; } }
      if (x.one) { on++; os += d; q.on = (q.on ?? 0) + 1; q.os = (q.os ?? 0) + d; } }
    let wn = 0, ws = 0; for (const q of pc.values()) if (q.cn && q.en) { wn += q.cn; ws += q.cn * (q.cs / q.cn - q.es / q.en); }
    let wo = 0, wos = 0; for (const q of pc.values()) if (q.cn && q.on) { wo += q.cn; wos += q.cn * (q.cs / q.cn - q.os / q.on); }
    return { cand: 100 * cs / cn, ex: 100 * es / en, diff: 100 * (cs / cn - es / en), within: 100 * ws / wn, exclusive: 100 * (cs / cn - xsum / xn),
      vsOneWithin: 100 * wos / wo, on, cn, en, per }; };
  const s = stat(xs, (x) => x.r.dw);
  const byG = new Map(); for (const r of rows) (byG.get(r.g) ?? byG.set(r.g, { rows: [], xs: [] }).get(r.g)).rows.push(r); for (const x of xs) byG.get(x.r.g).xs.push(x);
  const games = [...byG.values()]; let seed = 431; const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const bc = [], bd = [], bwi = [], bex = [], bvo = [], sw = new Float64Array(gi), sn = new Float64Array(gi);
  for (let b = 0; b < 400; b++) { sw.fill(0); sn.fill(0); const pick = []; for (let i = 0; i < games.length; i++) { const G = games[Math.floor(rnd() * games.length)]; pick.push(G); for (const r of G.rows) { sw[r.gi] += r.w; sn[r.gi]++; } }
    const ys = []; for (const G of pick) for (const x of G.xs) ys.push(x);
    const t = stat(ys, (x) => (sn[x.r.gi] > 1 ? x.r.w - sw[x.r.gi] / sn[x.r.gi] : 0)); bc.push(t.cand); bd.push(t.diff); bwi.push(t.within); bex.push(t.exclusive); bvo.push(t.vsOneWithin); }
  for (const a of [bc, bd, bwi, bex, bvo]) a.sort((x, y) => x - y);
  const per = [...s.per].map(([k, [n, sum, c]]) => ({ key: k, pair: c.names.join(' + '), c: c.c, n, win: r2(100 * sum / n) })).sort((a, b) => b.win - a.win);
  const report = { part: PART, candidates: C.length, holders: s.cn, cand: r2(s.cand), candCi: [r2(bc[10]), r2(bc[389])], existing: r2(s.ex), existingN: s.en,
    diff: r2(s.diff), diffCi: [r2(bd[10]), r2(bd[389])], pass: bc[10] > 0 && s.diff > 0,
    withinChampion: r2(s.within), withinCi: [r2(bwi[10]), r2(bwi[389])], exclusive: r2(s.exclusive), exclusiveCi: [r2(bex[10]), r2(bex[389])],
    oneCardHolders: s.on, vsOneCardWithin: r2(s.vsOneWithin), vsOneCardWithinCi: [r2(bvo[10]), r2(bvo[389])], per };
  writeFileSync(reportP, JSON.stringify(report, null, 1));
  console.log(JSON.stringify({ ...report, per: per.length, kept: per.filter((p) => p.win > 0).length }));
}
