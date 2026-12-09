// T431 plan point (الدروس-المستفادة.md: reversed creator claims are checked against the tree). Creator item claims judged "reversed"
// whose item the tree uses were re-checked inside the line (scratchpad reversed-items-line.mjs: players sharing >= 2 of the line's
// other items, holders vs non-holders). Kept when the even-id interval is below 0 and the odd-id interval too. Five passed; each is
// swapped for the item the line's non-holders bought most on even ids. Leak stated: the claims' "reversed" verdicts used all ids.
// Usage: node swap-reversed.mjs <builds dir, edited in place>
import { readFileSync, writeFileSync } from 'node:fs';
const SWAP = [
  { id: 51, line: 'حرجة بعيدة', from: 'Rapid Firecannon', to: 'Bloodthirster' },          // Caitlyn: even -1.9, odd -4.2
  { id: 81, line: 'سيف قريب', from: 'Blade of The Ruined King', to: 'The Collector' },    // Ezreal: even -3.0, odd -5.7
  { id: 74, line: 'نحل متآكل', from: "Zhonya's Hourglass", to: 'Shadowflame' },           // Heimerdinger: even -5.5, odd -5.7
  { id: 77, line: 'روح حرجة', from: "Rylai's Crystal Scepter", to: 'Stormsurge' },        // Udyr: even -4.7, odd -5.4
  { id: 267, line: 'موجة سحرية', from: 'Imperial Mandate', to: 'Ardent Censer' },         // Nami: even -4.8, odd -3.8
];
const dir = process.argv[2]; let n = 0;
for (const s of SWAP) { const p = `${dir}/${s.id}.json`, o = JSON.parse(readFileSync(p, 'utf8')); const b = o.builds.find((x) => x.name === s.line);
  if (!b) throw new Error(`no line ${s.line} for ${s.id}`); const i = b.items.indexOf(s.from); if (i < 0) throw new Error(`${s.from} not in ${s.line}`);
  if (b.items.includes(s.to)) b.items.splice(i, 1); else b.items[i] = s.to; b.t431swap = `${s.from} -> ${s.to}`; n++;
  writeFileSync(p, JSON.stringify(o, null, 1)); }
console.log(`swapped ${n}`);
