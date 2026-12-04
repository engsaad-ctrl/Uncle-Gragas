import { describe, expect, it } from 'vitest';
import { addRead, MAX_READS } from '../../src/app/cardRound.js';

// T404 mini read: rerolls add to the round; held cards and repeats never count twice.
describe('card round (T404 mini read)', () => {
  it('a reroll adds only the new cards, and each read is kept', () => {
    const a = addRead(undefined, 7, 67, [1, 2, 3], []);
    expect(a).toEqual({ game: 7, championId: 67, ids: [1, 2, 3], reads: [[1, 2, 3]], fresh: [1, 2, 3] });
    const b = addRead(a, 7, 67, [1, 4, 3], []);
    expect(b.ids).toEqual([1, 2, 3, 4]);
    expect(b.fresh).toEqual([4]);
    expect(b.reads).toEqual([[1, 2, 3], [1, 4, 3]]);
    expect(a.ids).toEqual([1, 2, 3]); // the old round is not changed
  });
  it('the same screen read twice adds nothing; held cards are left out', () => {
    const a = addRead(undefined, 7, 67, [1, 2, 3], [2]);
    expect(a.ids).toEqual([1, 3]);
    const b = addRead(a, 7, 67, [3, 1], [2]);
    expect(b.ids).toEqual([1, 3]);
    expect(b.fresh).toEqual([]);
  });
  it('stops at eight cards', () => {
    let r = addRead(undefined, 7, 67, [1, 2, 3], []);
    r = addRead(r, 7, 67, [4, 5, 6], []);
    r = addRead(r, 7, 67, [7, 8, 9], []);
    expect(r.ids).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(r.fresh).toEqual([7, 8]);
    expect(r.reads[2]).toEqual([7, 8]); // the ninth card is not on offer here, so no read names it
    r = addRead(r, 7, 67, [10, 11], []);
    expect(r.reads).toHaveLength(3); // a read of only cards past eight adds no read
  });
  it('keeps at most MAX_READS reads, and says so instead of adding one more', () => {
    let r = addRead(undefined, 7, 67, [1, 2], []);
    for (let i = 1; i < MAX_READS; i++) r = addRead(r, 7, 67, [1, 2], []);
    expect(r.reads).toHaveLength(MAX_READS);
    const over = addRead(r, 7, 67, [3], []);
    expect(over.full).toBe(true);
    expect(over.reads).toHaveLength(MAX_READS);
    expect(over.ids).toEqual([1, 2]);
  });
  it('a card of the round taken meanwhile (in F7) ends it: the next read starts a new round', () => {
    const a = addRead(undefined, 7, 67, [1, 2, 3], []);
    const b = addRead(a, 7, 67, [4, 5, 6], [2]);
    expect(b.ids).toEqual([4, 5, 6]);
    expect(b.reads).toEqual([[4, 5, 6]]);
  });
  it('a new match or champion starts a new round; a read with no cards keeps the round', () => {
    const a = addRead(undefined, 7, 67, [1, 2, 3], []);
    expect(addRead(a, 8, 67, [4], []).ids).toEqual([4]);
    expect(addRead(a, 7, 22, [4], []).ids).toEqual([4]);
    const empty = addRead(a, 7, 67, [], []);
    expect(empty.ids).toEqual([1, 2, 3]);
    expect(empty.reads).toEqual([[1, 2, 3]]);
  });
});
