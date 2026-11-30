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
      [entry({ offered: [A] }), /2 to 4/], [entry({ offered: [A, A, B] }), /2 to 4/], [entry({ offered: [A, B, C, 1004, 1005] }), /2 to 4/],
      [entry({ picked: H }), /not in the offer/], [entry({ held: [A] }), /already held/], [entry({ held: 'x' }), /bad held/],
      [entry({ fit: [{ id: A, pct: 50 }] }), /bad fit/], [entry({ fit: [{ id: A, pct: 50 }, { id: B, pct: 120 }, { id: C, pct: 1 }] }), /bad fit/],
      [entry({ keys: { [A]: 'R' } }), /bad keys/], [entry({ keys: { [H]: 'Q' } }), /bad keys/], [null, /bad entry/],
    ] as const) expect(() => parseOffer(bad, deps, now)).toThrow(why);
    expect(parseOffer(entry({ keys: { '1001.0': 'Q' } }), deps, now).keys).toEqual({ [A]: 'Q' });
  });

  it('a failed write can be retried, and writes never interleave', async () => {
    const t = world();
    t.w.fail = true; await expect(t.log.record(entry())).rejects.toThrow('disk');
    t.w.fail = false; expect(await t.log.record(entry())).toEqual({ saved: true });
    await Promise.all([t.log.record(entry({ held: [], offered: [A, B], picked: A, fit: undefined, keys: undefined })), t.log.record(entry({ held: [A], offered: [B, C], picked: C, fit: undefined, keys: undefined }))]);
    expect(t.w.lines.map((l) => JSON.parse(l).picked)).toEqual([B, A, C]);
  });
});
