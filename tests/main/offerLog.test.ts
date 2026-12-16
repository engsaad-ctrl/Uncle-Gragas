import { describe, expect, it } from 'vitest';
import { createOfferLog, parseOffer } from '../../src/main/offerLog.js';

// T308: the offer log main writes when he presses «اخترته» on an offer typed into F7.
const CHAMP = 25, A = 1001, B = 1002, C = 1003, H = 1375, GAME = 7300000001, EPOCH = 3;
const KNOWN = new Set([A, B, C, H, 1004]);
const world = () => {
  const w = { active: true, gameId: GAME as number | undefined, epoch: EPOCH, champion: CHAMP as number | undefined, lines: [] as string[], fail: false, slow: undefined as undefined | (() => void) };
  const log = createOfferLog({
    file: 'offer-log.jsonl', gameId: () => w.gameId, epoch: () => w.epoch, champion: () => w.champion, active: () => w.active,
    knownAugment: async (id) => KNOWN.has(id), now: () => new Date('2026-11-30T18:00:00Z'),
    append: async (_f, line) => {
      if (w.slow) await new Promise<void>((r) => { const go = w.slow!; w.slow = () => { go(); r(); }; });
      if (w.fail) throw new Error('disk'); w.lines.push(line);
    },
  });
  return { w, log };
};
const entry = (o: Record<string, unknown> = {}) => ({ game: EPOCH, championId: CHAMP, held: [H], offered: [A, B, C], picked: B, fit: [{ id: A, pct: 61 }, { id: B, pct: 72.4 }, { id: C, pct: 40 }], keys: { [A]: 'W' }, ...o });
const deps = { active: () => true, gameId: () => GAME, champion: () => CHAMP, epoch: () => EPOCH };

describe('the offer log (T308)', () => {
  it('writes one line with the game id, the offer, the pick, the fit and the keys, and nothing about the player', async () => {
    const t = world();
    expect(await t.log.record(entry())).toEqual({ saved: true });
    expect(t.w.lines).toHaveLength(1);
    expect(JSON.parse(t.w.lines[0])).toEqual({ v: 1, at: '2026-11-30T18:00:00.000Z', gameId: GAME, championId: CHAMP, held: [H], offered: [A, B, C], picked: B,
      fit: [{ id: A, pct: 61 }, { id: B, pct: 72 }, { id: C, pct: 40 }], keys: { [A]: 'W' } });
    expect(t.w.lines[0].endsWith('\n')).toBe(true);
  });

  it('does not write the same round twice, even when the repeat arrives during the first write', async () => {
    const t = world();
    await t.log.record(entry());
    expect(await t.log.record(entry({ offered: [C, B, A] }))).toEqual({ saved: false });
    expect(t.w.lines).toHaveLength(1);
    t.w.slow = () => undefined;
    const first = t.log.record(entry({ held: [H, B], offered: [A, C], picked: A, fit: undefined, keys: undefined }));
    const again = t.log.record(entry({ held: [B, H], offered: [C, A], picked: A, fit: undefined, keys: undefined }));
    await new Promise((r) => setTimeout(r, 0)); t.w.slow();
    expect(await first).toEqual({ saved: true });
    expect(await again).toEqual({ saved: false });
    expect(t.w.lines).toHaveLength(2);
  });

  it('refuses outside an active Mayhem match, without a game id, from an older match page, or for another champion', async () => {
    const t = world();
    t.w.active = false; await expect(t.log.record(entry())).rejects.toThrow(/offer-rejected: no active Mayhem match/);
    t.w.active = true; t.w.gameId = undefined; await expect(t.log.record(entry())).rejects.toThrow(/match unknown/);
    t.w.gameId = GAME; t.w.epoch = EPOCH + 1; await expect(t.log.record(entry())).rejects.toThrow(/another match/);
    t.w.epoch = EPOCH; await expect(t.log.record(entry({ championId: 99 }))).rejects.toThrow(/another champion/);
    expect(t.w.lines).toHaveLength(0);
  });

  it('writes only known augment ids, so no other number (an account id) can reach the file', async () => {
    const t = world();
    await expect(t.log.record(entry({ held: [123456789] }))).rejects.toThrow(/unknown augment/);
    await expect(t.log.record(entry({ offered: [A, 987654321], picked: A, fit: undefined, keys: undefined }))).rejects.toThrow(/unknown augment/);
    expect(t.w.lines).toHaveLength(0);
  });

  it('refuses a malformed offer instead of writing part of it', () => {
    const now = new Date();
    for (const [bad, why] of [
      [entry({ offered: [A] }), /2 to 8/], [entry({ offered: [A, A, B] }), /2 to 8/], [entry({ offered: [A, B, C, 1004, 1005, 1006, 1007, 1008, 1009] }), /2 to 8/],
      [entry({ reads: [[A, B], [H]] }), /bad reads/], [entry({ reads: [[A, B]] }), /bad reads/], [entry({ reads: [] }), /bad reads/], [entry({ reads: [[A, B], []] }), /bad reads/],
      [entry({ picked: H }), /not in the offer/], [entry({ held: [A] }), /already held/], [entry({ held: 'x' }), /bad held/],
      [entry({ fit: [{ id: A, pct: 50 }] }), /bad fit/], [entry({ fit: [{ id: A, pct: 50 }, { id: B, pct: 120 }, { id: C, pct: 1 }] }), /bad fit/],
      [entry({ keys: { [A]: 'R' } }), /bad keys/], [entry({ keys: { [H]: 'Q' } }), /bad keys/], [null, /bad entry/],
    ] as const) expect(() => parseOffer(bad, deps, now)).toThrow(why);
    expect(parseOffer(entry({ keys: { '1001.0': 'Q' } }), deps, now).keys).toEqual({ [A]: 'Q' });
  });

  it('T488: keeps the shown win chance of each card and its scorer, and refuses a bad one', () => {
    const now = new Date(), hy = [{ id: A, pct: 52.34 }, { id: B, pct: 49.1 }, { id: C, pct: 48.5 }];
    const e = parseOffer(entry({ hy, scorer: 'T488-2' }), deps, now);
    expect(e.hy).toEqual([{ id: A, pct: 52.3 }, { id: B, pct: 49.1 }, { id: C, pct: 48.5 }]);
    expect(e.scorer).toBe('T488-2');
    expect(() => parseOffer(entry({ hy, scorer: '<x>' }), deps, now)).toThrow(/bad scorer/);
    expect(() => parseOffer(entry({ hy: hy.slice(0, 2), scorer: 'tree' }), deps, now)).toThrow(/bad hy/);
    expect(() => parseOffer(entry({ hy: [{ id: A, pct: 101 }, hy[1], hy[2]], scorer: 'tree' }), deps, now)).toThrow(/bad hy/);
  });

  it('T404 mini read: a reroll round keeps up to 8 offered cards and each read, in order', async () => {
    const t = world();
    expect(await t.log.record(entry({ offered: [A, B, C, 1004], fit: undefined, keys: undefined, reads: [[A, B, C], [A, 1004, C]] }))).toEqual({ saved: true });
    expect(JSON.parse(t.w.lines[0]).reads).toEqual([[A, B, C], [A, 1004, C]]);
  });

  it('T404 mini read: a typed entry with the same cards does not stand in for a reader round (its reads are written)', async () => {
    const t = world();
    expect(await t.log.record(entry({ fit: undefined, keys: undefined }))).toEqual({ saved: true });
    const reader = await t.log.check(entry({ fit: undefined, keys: undefined, reads: [[A, B, C]] }));
    expect(await t.log.write(reader, 'mini:1')).toEqual({ saved: true });
    expect(await t.log.write(reader, 'mini:1')).toEqual({ saved: false }); // the same round's retry is not written twice
    expect(t.w.lines.map((l) => JSON.parse(l).reads)).toEqual([undefined, [[A, B, C]]]);
  });

  it('T404 mini read: an entry checked during the match is still written after the match ended (a retry)', async () => {
    const t = world();
    const e = await t.log.check(entry({ fit: undefined, keys: undefined, reads: [[A, B, C]] }));
    t.w.active = false; t.w.fail = true;
    await expect(t.log.write(e, 'mini:2')).rejects.toThrow('disk');
    t.w.fail = false;
    expect(await t.log.write(e, 'mini:2')).toEqual({ saved: true });
    expect(JSON.parse(t.w.lines[0]).picked).toBe(B);
  });

  it('T404 mini read: a reader round with one card read is kept; a typed offer still needs two', async () => {
    const t = world();
    expect(await t.log.record(entry({ offered: [A], picked: A, fit: undefined, keys: undefined, reads: [[A]] }))).toEqual({ saved: true });
    expect(() => parseOffer(entry({ offered: [A], picked: A, fit: undefined, keys: undefined }), deps, new Date())).toThrow(/2 to 8/);
  });

  it('a failed write can be retried, and writes never interleave', async () => {
    const t = world();
    t.w.fail = true; await expect(t.log.record(entry())).rejects.toThrow('disk');
    t.w.fail = false; expect(await t.log.record(entry())).toEqual({ saved: true });
    await Promise.all([t.log.record(entry({ held: [], offered: [A, B], picked: A, fit: undefined, keys: undefined })), t.log.record(entry({ held: [A], offered: [B, C], picked: C, fit: undefined, keys: undefined }))]);
    expect(t.w.lines.map((l) => JSON.parse(l).picked)).toEqual([B, A, C]);
  });
});
