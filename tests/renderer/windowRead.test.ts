import { describe, expect, it, vi } from 'vitest';
import { addRead, NO_MATCH_READ, offerEnded, offerReturns, sameOffer, withEarly } from '../../src/app/cardRound.js';
import { readForWindow } from '../../src/renderer/cardReaderView.js';

// Owner 2026-12-28 «اذا سويت رول وسويت سكرين شوت البرنامج مايحتفظ بالبطايق القديمه»: the window's one read button replaced the offer; the round is main's.
describe('the read button in the F7 window keeps the cards of the rolls before', () => {
  it('reads into the shared round, never a second picture of its own', async () => {
    const own = vi.fn();
    const r = await readForWindow(async () => ({ read: 3, fresh: 3, total: 6, ms: 200 }), own);
    expect(r).toEqual({ from: 'round', reply: { read: 3, fresh: 3, total: 6, ms: 200 } });
    expect(own).not.toHaveBeenCalled();
  });
  it('reads by itself only when main knows no match yet', async () => {
    expect(await readForWindow(async () => ({ error: NO_MATCH_READ }), async () => 'own')).toEqual({ from: 'window', reply: 'own' });
    expect(await readForWindow(async () => ({ error: 'جارٍ القراءة' }), async () => 'own')).toEqual({ from: 'round', reply: { error: 'جارٍ القراءة' } });
  });
  it('adds a roll to what the window read before the match was known', () => {
    const first = addRead(undefined, 0, 1, [1, 2, 3], []), second = addRead(first, 0, 1, [4, 5, 6], []);
    expect(second.ids).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('keeps those early cards once main starts the round, eight at most', () => {
    expect(withEarly([1, 2, 3], [3, 4, 5], [])).toEqual([1, 2, 3, 4, 5]);
    expect(withEarly([1, 2, 3], [4, 5], [2])).toEqual([1, 3, 4, 5]);
    expect(withEarly([1, 2, 3, 4, 5, 6], [7, 8, 9], [])).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(withEarly([], [4, 5], [])).toEqual([4, 5]);
  });
  it('a card he removed stays out when a roll is added', () => {
    expect(withEarly([], [1, 2, 3, 4], [], [2])).toEqual([1, 3, 4]);
    expect(withEarly([9], [1, 2, 3, 4], [], [2])).toEqual([9, 1, 3, 4]);
  });
});

// Codex review T784: the window says which offer it took a card from.
describe('an offer ended in the F7 window', () => {
  const round = { game: 7, championId: 99, ids: [1, 2, 3], reads: [[1, 2, 3]], fresh: [1, 2, 3] };
  it('ends the round main keeps, also while the client connection is lost', () => {
    expect(offerEnded(round, { game: 7, championId: 99 }, { game: 7, championId: 99 })).toEqual({ ends: true, clear: true });
    expect(offerEnded(round, { game: undefined, championId: 99 }, { game: 7, championId: 99 })).toEqual({ ends: true, clear: true }); // a window drawn before the match was known
    expect(offerEnded(round, { game: 7, championId: 99 }, { game: undefined, championId: undefined })).toEqual({ ends: true, clear: true });
  });
  it('leaves another match’s round and its running read alone', () => {
    expect(offerEnded({ ...round, game: 8 }, { game: 7, championId: 99 }, { game: 8, championId: 99 })).toEqual({ ends: false, clear: false });
    expect(offerEnded({ ...round, championId: 5 }, { game: undefined, championId: 99 }, { game: 7, championId: 5 })).toEqual({ ends: false, clear: false });
  });
  it('drops a read still running when no round is stored yet', () => {
    expect(offerEnded(undefined, { game: 7, championId: 99 }, { game: 7, championId: 99 })).toEqual({ ends: true, clear: false });
  });
});

// Codex review T784: the press clears the offer before main answers the mark.
describe('a pick that was not kept gives the offer back', () => {
  const at = { game: 7, championId: 99, gen: 3 };
  it('returns the cards after a refused mark, or one lost to a redraw of the same match', () => {
    expect(offerReturns('refused', at, at)).toBe(true);
    expect(offerReturns('lost', at, at)).toBe(true);
    expect(offerReturns('lost', { ...at, game: undefined }, at)).toBe(true); // pressed before the match was known
  });
  it('leaves the page alone after a kept mark, a newer read, or another match or champion', () => {
    expect(offerReturns('kept', at, at)).toBe(false);
    expect(offerReturns('refused', at, { ...at, gen: 4 })).toBe(false);
    expect(offerReturns('lost', at, { ...at, game: 8 })).toBe(false);
    expect(offerReturns('lost', at, { ...at, championId: 5 })).toBe(false);
  });
  it('a press that waited while the match changed is not marked in the new one', () => {
    expect(sameOffer({ game: 7, championId: 99 }, { game: 8, championId: 99 })).toBe(false);
    expect(sameOffer({ game: 7, championId: 99 }, { game: 7, championId: 5 })).toBe(false);
    expect(sameOffer({ game: undefined, championId: 99 }, { game: 7, championId: 99 })).toBe(true);
  });
});
