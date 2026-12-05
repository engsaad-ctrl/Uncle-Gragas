import { describe, expect, it } from 'vitest';
import { addManual, addRead } from '../../src/app/cardRound.js';
import { parseOffer } from '../../src/main/offerLog.js';
import { createPickDesk } from '../../src/main/pickLog.js';

// Owner 2026-12-05 (preview «اعتمد»): a card the read missed, added by hand; a Transmute card replaced by the card it became.
describe('hand-added cards in the read round', () => {
  it('joins the round after the read cards, marked as hand-added, and a later reroll keeps it', () => {
    const a = addRead(undefined, 7, 67, [1, 2], []);
    const b = addManual(a, 7, 67, 9, []);
    expect(b).toEqual({ game: 7, championId: 67, ids: [1, 2, 9], reads: [[1, 2]], fresh: [], manual: [9] });
    const c = addRead(b, 7, 67, [1, 4], []);
    expect(c.ids).toEqual([1, 2, 9, 4]);
    expect(c.manual).toEqual([9]);
    expect(a.ids).toEqual([1, 2]); // the old round is not changed
  });
  it('starts a round when there is none, or when a card of the old one is held now', () => {
    expect(addManual(undefined, 7, 67, 9, [])).toEqual({ game: 7, championId: 67, ids: [9], reads: [], fresh: [], manual: [9] });
    const old = addRead(undefined, 7, 67, [1, 2], []);
    expect(addManual(old, 7, 67, 9, [1])).toEqual({ game: 7, championId: 67, ids: [9], reads: [], fresh: [], manual: [9] });
    expect(addManual(old, 8, 67, 9, []).ids).toEqual([9]); // another match
  });
  it('refuses a held card, a card already on offer and a ninth card', () => {
    const a = addRead(undefined, 7, 67, [1, 2, 3, 4, 5, 6, 7, 8], []);
    expect(() => addManual(a, 7, 67, 2, [])).toThrow('موجودة');
    expect(() => addManual(a, 7, 67, 9, [])).toThrow('ممتلئ');
    expect(() => addManual(undefined, 7, 67, 5, [5])).toThrow('عندك');
  });
  it('a round without hand-added cards looks as before', () => {
    expect(addRead(addRead(undefined, 7, 67, [1], []), 7, 67, [2], [])).not.toHaveProperty('manual');
  });
});

describe('the offer log with hand-added cards', () => {
  const CHAMP = 25, A = 1001, B = 1002, C = 1003, EPOCH = 3;
  const deps = { active: () => true, gameId: () => 7300000001, champion: () => CHAMP, epoch: () => EPOCH };
  const at = new Date('2026-12-05T18:00:00Z');
  const entry = (o: Record<string, unknown>) => ({ game: EPOCH, championId: CHAMP, held: [], offered: [A, B, C], picked: C, ...o });
  it('writes the hand-added cards, which need not be in a read', () => {
    expect(parseOffer(entry({ reads: [[A, B]], manual: [C] }), deps, at)).toMatchObject({ reads: [[A, B]], manual: [C] });
    expect(parseOffer(entry({ offered: [C], reads: [], manual: [C] }), deps, at)).toMatchObject({ offered: [C], reads: [], manual: [C] });
  });
  it('refuses hand-added cards outside the offer, on a typed offer, or an offered card in neither', () => {
    expect(() => parseOffer(entry({ reads: [[A, B]], manual: [1004] }), deps, at)).toThrow('bad manual');
    expect(() => parseOffer(entry({ manual: [C] }), deps, at)).toThrow('bad manual');
    expect(() => parseOffer(entry({ reads: [[A]], manual: [C] }), deps, at)).toThrow('bad reads');
    expect(() => parseOffer(entry({ reads: [] }), deps, at)).toThrow('bad reads');
  });
  it('a reader round without hand-added cards has no manual field', () => {
    expect(parseOffer(entry({ reads: [[A, B, C]] }), deps, at)).not.toHaveProperty('manual');
  });
});

describe('a Transmute card replaced by the card it became', () => {
  const CHAMP = 24, T = 1238, A = 1001, TAP = 1081;
  const world = () => {
    const w = { game: 1, champion: CHAMP as number | undefined, level: 7 };
    const desk = createPickDesk({
      game: () => w.game, champion: () => w.champion, active: () => true,
      readLive: async () => ({ level: w.level }), knownAugment: async (id) => [T, A, TAP].includes(id),
    });
    return { w, desk };
  };
  it('keeps its place in the order and its recorded level', async () => {
    const t = world();
    await t.desk.mark(1, CHAMP, A, true);
    t.w.level = 11; await t.desk.mark(1, CHAMP, T, true);
    t.w.level = 12;
    const before = t.desk.get(1, CHAMP)!.version;
    const s = await t.desk.replace(1, CHAMP, T, TAP);
    expect(s.held).toEqual([{ id: A, recordedLevel: 7 }, { id: TAP, recordedLevel: 11 }]);
    expect(s.version).toBeGreaterThan(before);
    expect(t.desk.progressFor(CHAMP, [A, TAP])).toMatchObject({ acquiredLevels: { [A]: 7, [TAP]: 11 } });
  });
  it('refuses a card not held, a card already held, an unknown card and another match', async () => {
    const t = world();
    await t.desk.mark(1, CHAMP, T, true);
    await t.desk.mark(1, CHAMP, A, true);
    await expect(t.desk.replace(1, CHAMP, TAP, A)).rejects.toThrow('card not held');
    await expect(t.desk.replace(1, CHAMP, T, A)).rejects.toThrow('card already held');
    await expect(t.desk.replace(1, CHAMP, T, 999)).rejects.toThrow('unknown augment');
    await expect(t.desk.replace(2, CHAMP, T, TAP)).rejects.toThrow('stale');
    expect(t.desk.get(1, CHAMP)!.held.map((h) => h.id)).toEqual([T, A]);
  });
});
