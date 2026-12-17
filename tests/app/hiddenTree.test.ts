import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { adaptItems, buildLine, fitOffer } from '../../src/app/augmentTree.js';

// Owner 2026-12-17 «الشجرة مخفيه ويظهر اثرها على نسب البطاقات فقط»: no tree page, map or tree wording on any screen.
describe('T523: the tree is hidden', () => {
  it('no screen text, tab or route names the tree', () => {
    expect(readFileSync('static/index.html', 'utf8')).not.toMatch(/شجر|#\/tree/);
    for (const f of readdirSync('src/renderer')) {
      const code = readFileSync(`src/renderer/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !/^\s*\/\//.test(l)).map((l) => l.replace(/\s\/\/ .*$/, '')).join('\n');
      expect(code, f).not.toMatch(/شجر|#\/tree/);
    }
  });
  it("Camille, Kled and Rek'Sai have card numbers and a full build (T522)", () => {
    for (const id of ['164', '240', '421']) {
      const t = AUGMENT_TREES[id], line = buildLine(t, [])!;
      expect(adaptItems(line.items, { damage: 'physical', frontline: false }, undefined, [], { champion: Number(id), held: [] }).items).toHaveLength(6);
      expect(fitOffer(t, [1007, 1030, 1401], []).every((f) => Number.isFinite(f.fit))).toBe(true);
    }
  });
});
