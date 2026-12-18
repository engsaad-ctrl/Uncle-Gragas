import { describe, expect, it } from 'vitest';
import { createPickDesk } from '../../src/main/pickLog.js';
import { heldInLog } from '../../src/main/offerLog.js';

// T537 (owner 2026-12-18): the app opened in the middle of a match brings back the cards of this match's rounds in offer-log.jsonl.
const CHAMP = 25, A = 1001, B = 1002, C = 1003;
const desk = (live = true) => { const w = { game: 1, champion: CHAMP as number | undefined };
  return { w, d: createPickDesk({ game: () => w.game, champion: () => w.champion, active: () => live, readLive: async () => ({ level: 9 }), knownAugment: async (id) => [A, B, C].includes(id) }) }; };
const line = (o: object) => JSON.stringify({ v: 1, at: '2026-12-18T09:00:00.000Z', ...o });

describe('the cards a match log holds (heldInLog)', () => {
  const text = [line({ gameId: 7, championId: CHAMP, held: [], offered: [A, 5], picked: A }), 'not json', line({ gameId: 8, championId: CHAMP, held: [], offered: [C], picked: C }),
    line({ gameId: 7, championId: 99, held: [], offered: [C], picked: C }), line({ gameId: 7, championId: CHAMP, held: [A], offered: [B, 6], picked: B }), ''].join('\n');
  it('gives the last round of this match and champion: its held cards, then the one taken', () => { expect(heldInLog(text, 7, CHAMP)).toEqual([A, B]); });
  it('gives nothing for a match or champion the log does not hold', () => { expect(heldInLog(text, 9, CHAMP)).toEqual([]); expect(heldInLog(text, 8, 99)).toEqual([]); expect(heldInLog('', 7, CHAMP)).toEqual([]); });
});

describe('bringing the cards back into an empty pick log (restore)', () => {
  it('marks them in order with no level, and the log never counts as complete', async () => {
    const { d } = desk();
    expect(await d.restore({ game: 1, championId: CHAMP }, [A, B, 4242])).toBe(true);
    expect(d.get(1, CHAMP)).toMatchObject({ held: [{ id: A }, { id: B }], startedBeforeOffers: false, canDeclare: false, declaredComplete: false });
    expect(d.progressFor(CHAMP, [A, B])).toEqual({ acquiredLevels: {}, historySource: 'recorded-at-mark' });
    expect(await d.mark(1, CHAMP, C, true)).toMatchObject({ held: [{ id: A }, { id: B }, { id: C, recordedLevel: 9 }] });
  });
  it('leaves a log that already has a mark, another match, and a time with no match alone', async () => {
    const { d } = desk();
    await d.mark(1, CHAMP, C, true);
    expect(await d.restore({ game: 1, championId: CHAMP }, [A, B])).toBe(false);
    expect(d.get(1, CHAMP)?.held.map((h) => h.id)).toEqual([C]);
    expect(await d.restore({ game: 2, championId: CHAMP }, [A])).toBe(false);
    expect(await desk(false).d.restore({ game: 1, championId: CHAMP }, [A])).toBe(false);
    expect(await desk().d.restore({ game: 1, championId: CHAMP }, [4242])).toBe(false);
  });
});
