// T431 step 4 (declared in RESULTS.md "Builds"): a full build for each candidate pair that won on both test parts, from EVEN-id holders
// of the pair (both cards, 3+ finished items): items = their most finished non-boot items, skipping one that breaks a T423 rule
// (one per group, other damage side; kind = what the items read); boots = their most bought; support cards = the cards they co-hold
// most, of the champion's cards with shrunk win >= 0 on even ids and not of the other damage side, up to 4.
// Usage: node make-builds.mjs <appRoot dist> <all2.json> <priors-even.json> <candidates-a-kept.json> <report-b.json> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { loadRules } from '../T423-paper-fixes/rules.mjs';
const [root, gamesPath, priorsPath, candP, repBP, outP] = process.argv.slice(2);
const R = await loadRules(root), base = (n) => R.BASE[n] ?? n;
const { frontlineCount } = await import(pathToFileURL(root + '/dist/app/profilePage.js'));
const { CARD_KIND } = await import(pathToFileURL(root + '/dist/ai/augmentTreesData.js'));
const raw = JSON.parse(readFileSync(`${process.env.APPDATA}/LOL_helper/cdragon/default/items.json`, 'utf8')).data.filter((i) => i.id < 10000);
const BOOTS = /Boots|Greaves|Treads|Steelcaps|Shoes|Swiftness|Lucidity|Symbiotic|Synchronized|Gunmetal|Crimson|Spellslinger|Armored Advance|Chainlaced|Forever Forward/;
const fin = new Map(raw.filter((i) => i.priceTotal >= 2000 && !BOOTS.test(i.name) && i.id !== 4403).map((i) => [i.id, base(i.name)]));
const bootOf = new Map(raw.filter((i) => BOOTS.test(i.name) && i.priceTotal >= 900).map((i) => [i.id, i.name]));
const aug = JSON.parse(readFileSync(process.env.APPDATA + '/LOL_helper/augments.json', 'utf8')).data.augments;
const canon = new Map(), nameOf = new Map(), allIds = new Map();
for (const a of aug) { const ids = a.ids ?? [a.id]; for (const id of ids) canon.set(id, ids[0]); nameOf.set(ids[0], a.enName || a.name); allIds.set(ids[0], ids); }
const kindOfCard = (c) => { for (const id of allIds.get(c) ?? [c]) if (CARD_KIND[String(id)]) return CARD_KIND[String(id)]; return null; };
const champs = JSON.parse(readFileSync(`${process.env.APPDATA}/LOL_helper/cdragon/default/champion-summary.json`, 'utf8')); const cname = new Map((champs.data ?? champs).map((c) => [c.id, c.name]));
// Codex review P1: part b does not pick builds; every part-a kept pair (the cohort part b tested) gets a build. Part b's per-pair
// number is kept only as information (repBP, keyed by champion + canonical ids).
const perB = new Map(JSON.parse(readFileSync(repBP, 'utf8')).per.map((p) => [p.key, p]));
const C = JSON.parse(readFileSync(candP, 'utf8'));
const PR = JSON.parse(readFileSync(priorsPath, 'utf8')); const prior = (c) => PR.prior[c] ?? 0.5;
const tf = (g, p) => { const mine = g.players.filter((q) => q !== p && q.win === p.win), foe = g.players.filter((q) => q.win !== p.win); const m = (l) => (l.length ? l.reduce((s, q) => s + prior(q.champion), 0) / l.length : 0.5); const x = m(mine) - m(foe); return PR.cuts.filter((c) => x > c).length; };
const want = new Set(C.map((x) => x.c)); const rows = [];
for (const g of JSON.parse(readFileSync(gamesPath, 'utf8'))) { if (g.id % 2 === 1) continue;
  for (const p of g.players) { if (!want.has(p.champion)) continue;
    const have = [...new Set((p.items ?? []).map((i) => fin.get(i % 10000)).filter(Boolean))]; if (have.length < 3) continue;
    const foes = g.players.filter((q) => q.win !== p.win).map((q) => q.champion);
    rows.push({ c: p.champion, w: p.win ? 1 : 0, have, boots: (p.items ?? []).map((i) => bootOf.get(i % 10000)).find(Boolean), cards: [...new Set((p.augments ?? []).map((x) => canon.get(x) ?? x))], k: `${p.champion}:${have.length}:${frontlineCount(foes)}:${tf(g, p)}` }); } }
const grp = new Map(); for (const r of rows) (grp.get(r.k) ?? grp.set(r.k, []).get(r.k)).push(r);
for (const g of grp.values()) { const m = g.reduce((s, r) => s + r.w, 0) / g.length; for (const r of g) r.dw = g.length > 1 ? r.w - m : 0; }
const cardWin = new Map(); for (const r of rows) for (const id of r.cards) { const k = `${r.c}:${id}`; const s = cardWin.get(k) ?? cardWin.set(k, [0, 0]).get(k); s[0]++; s[1] += r.dw; }
const shrunk = (c, id) => { const s = cardWin.get(`${c}:${id}`); return s ? 100 * s[1] / (s[0] + 50) : 0; };
const out = [];
for (const x of C) { const H = rows.filter((r) => r.c === x.c && x.cards.every((id) => r.cards.includes(id)));
  const cnt = new Map(), bt = new Map(), co = new Map();
  for (const r of H) { for (const n of r.have) cnt.set(n, (cnt.get(n) ?? 0) + 1); if (r.boots) bt.set(r.boots, (bt.get(r.boots) ?? 0) + 1); for (const id of r.cards) if (!x.cards.includes(id)) co.set(id, (co.get(id) ?? 0) + 1); }
  const ranked = [...cnt].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  // the kind the holders' top items read decides the side; then fill skipping group clashes and other-side items
  // Codex review P2: items a core card needs go in first (any-of: the member its holders finish most); a build that still breaks a
  // rule is not written (reported instead).
  const kind = R.kindOf(ranked.slice(0, 5)); const stub = { cards: x.names, kind };
  const items = R.required(stub, [], (g) => [...g].sort((p, q) => (cnt.get(q) ?? 0) - (cnt.get(p) ?? 0))[0]);
  for (const n of ranked) { if (items.length >= 5) break; if (items.includes(n) || R.offSide(n, kind) || items.some((p) => R.sameGroupClash(stub, p, n))) continue; items.push(n); }
  const b = { cards: x.names, kind: R.kindOf(items), items };
  const side = (id) => { const k = kindOfCard(id); return (['ap', 'tankap'].includes(b.kind) && k === 'ad') || (['ad', 'crit'].includes(b.kind) && k === 'ap'); };
  const support = [...co].sort((a, c) => c[1] - a[1]).map(([id]) => id).filter((id) => shrunk(x.c, id) >= 0 && !side(id))
    // a support card whose own item need (Upgrade cards) the items do not meet would break a T423 rule: skipped
    .filter((id) => R.buildNeeds({ cards: [nameOf.get(id)] }).every((g) => g.some((n) => items.includes(n)))).slice(0, 4);
  const cards = [...x.names, ...support.map((id) => nameOf.get(id)).filter(Boolean)];
  const pb = perB.get(`${x.c}|${x.cards.join(',')}`);
  out.push({ key: `${x.c}|${x.cards.join(',')}`, partB: pb ? { n: pb.n, win: pb.win } : null, id: x.c, champion: cname.get(x.c), core: x.names, link: x.link, kind: b.kind, cards, boots: [...bt].sort((a, c) => c[1] - a[1])[0]?.[0] ?? null, items,
    holders: H.length, itemShare: items.map((n) => Math.round(100 * (cnt.get(n) ?? 0) / H.length)), breaks: R.breaks({ ...b, cards }, items), win: { even: x.win, existing: x.existing } }); }
writeFileSync(outP, JSON.stringify(out.filter((b) => !b.breaks.length), null, 1));
console.log(`builds ${out.length}; with rule breaks (not written) ${out.filter((b) => b.breaks.length).length}`);
for (const b of out.filter((b) => b.breaks.length)) console.log(`  ${b.champion} ${b.core.join(' + ')}: ${b.breaks.join('; ')}`);
