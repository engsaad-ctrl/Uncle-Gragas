// T995: One Hit Wonder names the ability it pays on, and its number is no longer the same for everyone.
import { expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
it('One Hit Wonder names an ability, within 8 points of 50', () => {
  const rows = Object.values(AUGMENT_TREES).map((t) => t.a['3060' as never] as unknown as [number, string] | undefined).filter((r) => !!r);
  expect(rows.length).toBeGreaterThan(160);
  for (const r of rows) { expect(r![1]).toMatch(/7\.5%/); expect(Math.abs(r![0] - 50)).toBeLessThanOrEqual(8); }
  expect(new Set(rows.map((r) => r![0])).size).toBeGreaterThan(3);
  expect(rows.filter((r) => /^اختر [QWER]:/.test(r![1])).length).toBeGreaterThan(110);
});
