// T991: the four slot cards name their ability; no reason calls a card unknown whose text is known.
import { expect, it } from 'vitest';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
it('HEAVY Q, POWER W, THRASH E, DOOM R', () => {
  for (const [id, key] of [[3170, 'Q'], [3171, 'W'], [3172, 'E'], [3173, 'R']] as const) for (const [c, t] of Object.entries(AUGMENT_TREES)) if (t.a[id] && [3170, 3171, 3172, 3173].every((i) => t.a[i])) expect(t.a[id]![1], `${c} ${id}`).toContain(`يقوّي ${key}:`);
});
