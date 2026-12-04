import { describe, expect, it } from 'vitest';
import { familyNote } from '../../src/app/augmentFamilies.js';
import { FAMILY_GROUPS, FAMILY_PAIRS, type Named } from '../../src/ai/familyData.js';

const pair = (a: string, b: string) => FAMILY_PAIRS.find((p) => p.a[0] === a && p.b[0] === b)!;
const id = (n: Named) => n[1][0];
const twin = (n: Named) => n[1][n[1].length - 1];
const dash = FAMILY_GROUPS.find((g) => g.users)!, ult = FAMILY_GROUPS.find((g) => g.cards)!;
const named = (list: Named[] | undefined, name: string) => list!.find((n) => n[0] === name)!;

describe('augment families (T398)', () => {
  it('every card name resolved to ids', () => {
    for (const p of FAMILY_PAIRS) for (const n of [p.a, p.b, ...(p.cards ?? [])]) expect(n[1].length, n[0]).toBeGreaterThan(0);
    for (const g of FAMILY_GROUPS) for (const n of [...(g.users ?? []), ...(g.givers ?? []), ...(g.cards ?? [])]) expect(n[1].length, n[0]).toBeGreaterThan(0);
    const names = new Set(ult.cards!.map((n) => n[0]));
    for (const c of [...(ult.more ?? []), ...(ult.each ?? []), ...(ult.bad ?? []).flat()]) expect(names.has(c), c).toBe(true);
  });
  it('a pair names the held partner, the reason and the item it leans on, from either side and either twin id', () => {
    const p = pair('Mind to Matter', 'Overflow');
    expect(twin(p.a)).not.toBe(id(p.a)); expect(twin(p.b)).not.toBe(id(p.b)); // both cards really have a twin here
    for (const [offer, hold] of [[id(p.a), id(p.b)], [twin(p.a), twin(p.b)], [id(p.a), twin(p.b)], [twin(p.a), id(p.b)]]) {
      const n = familyNote(offer, [hold])!;
      expect(n.family).toBe('عائلة المانا');
      expect(n.text).toContain('Overflow'); expect(n.text).toContain("Seraph's Embrace");
    }
    expect(familyNote(id(p.b), [id(p.a)])!.text).toContain('Mind to Matter');
  });
  it('nothing before a partner is held; a twin of the offered card is not a partner', () => {
    const p = pair('Mind to Matter', 'Overflow');
    expect(familyNote(id(p.a), [])).toBeUndefined();
    expect(familyNote(id(p.a), [twin(p.a)])).toBeUndefined();
  });
  it('the third card of a held pair, with its own reason', () => {
    const p = pair('Steel Your Heart', 'Tank Engine');
    const t = familyNote(id(p.cards![0]), [id(p.a), id(p.b)])!.text;
    expect(t).toContain('القطعة الثالثة'); expect(t).toContain('Sap Magic');
  });
  it('dash family: wording follows what is held', () => {
    const sr = named(dash.users, 'Shadow Runner'), ew = named(dash.users, 'Earthwake'), d = named(dash.givers, 'Dashing'), q = named(dash.givers, 'Quickstep');
    expect(familyNote(id(d), [id(sr), id(ew)])!.text).toContain('القطعة الثالثة');
    const one = familyNote(id(q), [id(ew)])!.text; // a giver with one user: a pair, not a trio
    expect(one).toContain('Earthwake'); expect(one).not.toContain('القطعة الثالثة');
    const users = familyNote(id(ew), [id(sr)])!.text; // two users: asks for a giver
    expect(users).toContain('Dashing'); expect(users).toContain('تكمل الثلاثي'); expect(users).not.toContain('القطعة الثالثة');
    expect(familyNote(id(ew), [id(sr), id(d)])!.text).toContain('القطعة الثالثة');
    expect(familyNote(id(ew), [id(q)])!.text).toContain('Quickstep');
  });
  it('ult family needs three distinct cards with no bad pair anywhere in the set', () => {
    const r = named(ult.cards, 'Ultimate Recursion'), k = named(ult.cards, "It's Killing Time"), f = named(ult.cards, 'Final Form'), s = named(ult.cards, 'Stuck In Here With Me');
    const u = named(ult.cards, 'Ultimate Unstoppable');
    expect(familyNote(id(r), [id(k)])).toBeUndefined();
    const t = familyNote(id(r), [id(k), id(f)])!;
    expect(t.family).toBe('عائلة الألتي'); expect(t.text).toContain('تعيد الألتي أسرع'); expect(t.text).toContain('Final Form');
    expect(familyNote(id(s), [id(r), id(k)])).toBeUndefined(); // the offered card is in the bad pair
    expect(familyNote(id(f), [id(r), id(s)])).toBeUndefined(); // the bad pair is between two held cards
    const skip = familyNote(id(s), [id(r), id(k), id(f)])!.text; // a bad held card is left out, the other two still make a trio
    expect(skip).toContain("It's Killing Time"); expect(skip).not.toContain('Ultimate Recursion');
    expect(u[1].length).toBeGreaterThan(1);
    expect(familyNote(id(r), [id(u), twin(u)])).toBeUndefined(); // two ids of one card count once
  });
});
