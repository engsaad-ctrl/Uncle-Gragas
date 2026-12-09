// Weapon of Destiny (3081): your first legendary item becomes the weapon and grows with takedowns. Proxy for "first legendary":
// the first finished item (2000+ gold, not boots) in the final item slots (the weapon cannot be sold, so it keeps its slot).
// For each first item X, within champion: win of players who took WoD as FIRST card with X first, minus players without WoD with X
// first (same champion). Pooled over champions with weights n1*n0/(n1+n0). HALF=even|a|b.
import { readFileSync } from 'node:fs';
const raw = JSON.parse(readFileSync(`${process.env.APPDATA}/LOL_helper/cdragon/default/items.json`, 'utf8')).data.filter((i) => i.id < 10000);
const BOOTS = /Boots|Greaves|Treads|Steelcaps|Shoes|Swiftness|Lucidity|Symbiotic|Synchronized|Gunmetal|Crimson|Spellslinger|Armored Advance|Chainlaced|Forever Forward/;
const BASE = { Muramana: 'Manamune', "Seraph's Embrace": "Archangel's Staff", Fimbulwinter: "Winter's Approach" };
const fin = new Map(raw.filter((i) => i.priceTotal >= 2000 && !BOOTS.test(i.name) && i.id !== 4403).map((i) => [i.id, BASE[i.name] ?? i.name]));
const H = process.env.HALF || 'even', keep = (id) => H === 'even' ? id % 2 === 0 : id % 2 === 1 && ((Math.floor(id / 2) % 2 === 0) === (H === 'a'));
const S = new Map(); // item -> champ -> [n1,w1,n0,w0]
for (const g of JSON.parse(readFileSync(process.argv[2], 'utf8'))) { if (!keep(g.id)) continue;
  for (const p of g.players) { const first = (p.items ?? []).map((i) => fin.get(i % 10000)).find(Boolean); if (!first) continue;
    const a = p.augments ?? []; const wod = a[0] === 3081; if (!wod && a.includes(3081)) continue;
    const c = ((S.get(first) ?? S.set(first, new Map()).get(first)).get(p.champion) ?? (S.get(first).set(p.champion, [0, 0, 0, 0]), S.get(first).get(p.champion)));
    if (wod) { c[0]++; c[1] += p.win ? 1 : 0; } else { c[2]++; c[3] += p.win ? 1 : 0; } } }
const out = [];
for (const [it, by] of S) { let w = 0, d = 0, v = 0, n1 = 0; for (const c of by.values()) { if (!c[0] || !c[2]) continue; const p1 = c[1] / c[0], p0 = c[3] / c[2], wt = c[0] * c[2] / (c[0] + c[2]); w += wt; d += wt * (p1 - p0); v += wt * wt * ((p1 * (1 - p1) + 0.25 / c[0]) / c[0] + (p0 * (1 - p0) + 0.25 / c[2]) / c[2]); n1 += c[0]; }
  if (n1 >= 300) out.push({ it, n1, d: 100 * d / w, se: 100 * Math.sqrt(v) / w }); }
out.sort((a, b) => b.d - a.d);
console.log(`half ${H}: items with 300+ WoD-first players: ${out.length}`);
for (const x of out) console.log(`${x.it.padEnd(30)} n ${String(x.n1).padStart(5)}  WoD gain ${x.d.toFixed(1).padStart(5)} [${(x.d - 1.96 * x.se).toFixed(1)}, ${(x.d + 1.96 * x.se).toFixed(1)}]`);
