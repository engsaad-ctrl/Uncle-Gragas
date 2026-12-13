// priors-even.json exactly as gen-item-win.mjs (PRIORS_OUT) computes it: champion win rate shrunk to 50% (+100/+200) on even game ids,
// and the quintile cuts of the teammates-minus-enemies prior gap. Usage: node priors.mjs <games.json> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
const [gamesPath, out] = process.argv.slice(2);
const sel = JSON.parse(readFileSync(gamesPath, 'utf8')).filter((g) => g.s <= 4);
const pw = new Map(); for (const g of sel) for (const p of g.players) { const o = pw.get(p.champion) ?? pw.set(p.champion, [0, 0]).get(p.champion); o[0] += p.win ? 1 : 0; o[1]++; }
const prior = (c) => { const o = pw.get(c) ?? [0, 0]; return (o[0] + 100) / (o[1] + 200); };
const gapOf = (g, p) => { const mine = g.players.filter((q) => q !== p && q.win === p.win), foe = g.players.filter((q) => q.win !== p.win); const m = (l) => (l.length ? l.reduce((s, q) => s + prior(q.champion), 0) / l.length : 0.5); return m(mine) - m(foe); };
const gaps = []; for (const g of sel) for (const p of g.players) gaps.push(gapOf(g, p)); gaps.sort((a, b) => a - b);
const cuts = [0.2, 0.4, 0.6, 0.8].map((q) => gaps[Math.floor(q * gaps.length)]);
writeFileSync(out, JSON.stringify({ prior: Object.fromEntries([...pw.keys()].map((c) => [c, prior(c)])), cuts }));
console.log('even games', sel.length, 'champions', pw.size, 'cuts', cuts.map((c) => c.toFixed(4)).join(' '));
