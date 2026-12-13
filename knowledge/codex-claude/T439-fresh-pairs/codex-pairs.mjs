// Pulls Codex's picked pairs out of codex-review.md (the fenced json block) -> codex-pairs.json, canonical order, minus pairs already
// in a given candidate file. Usage: node codex-pairs.mjs <codex-review.md> <out.json> <already.json>
import { readFileSync, writeFileSync } from 'node:fs';
const [inP, outP, alreadyP] = process.argv.slice(2);
const t = readFileSync(inP, 'utf8'); const fence = '`'.repeat(3);
const j = JSON.parse(t.slice(t.indexOf(fence + 'json') + 7, t.lastIndexOf(fence)));
const key = (x) => `${x.c}|${[...x.cards].sort((a, b) => a - b).join(',')}`;
const have = new Set(JSON.parse(readFileSync(alreadyP, 'utf8')).map(key));
const out = j.pairs.map((p) => ({ ...p, cards: [...p.cards].sort((a, b) => a - b), source: 'codex' })).filter((p) => !have.has(key(p)));
writeFileSync(outP, JSON.stringify(out, null, 1));
console.log('codex pairs', j.pairs.length, 'new (not in the 333)', out.length);
