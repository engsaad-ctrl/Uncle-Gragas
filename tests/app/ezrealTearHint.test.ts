import { describe, expect, it } from 'vitest';
import { ezrealTearHint } from '../../src/app/ezrealPurchases.js';

describe('Ezreal Tear hint in the tree panel (T441, Codex A3, owner 2026-11-09)', () => {
  it('Tear alone first, Manamune after its stacks, nothing once complete', () => {
    expect(ezrealTearHint('start')).toContain('Tear of the Goddess وحده');
    expect(ezrealTearHint('charging')).toContain('لم تكتمل');
    expect(ezrealTearHint('ready')).toContain('كمّل Manamune الآن');
    expect(ezrealTearHint('complete')).toBeUndefined();
  });
});
