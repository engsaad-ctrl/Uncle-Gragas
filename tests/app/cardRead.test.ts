import { describe, expect, it } from 'vitest';
import { likeness, matchCards, normalizeName, splitColumns, type OcrLine, type OcrWord } from '../../src/app/cardRead.js';

// T404: the words Windows reads from the game's screen, turned into the offered cards.
const LIST = [
  { id: 1, enName: 'With Haste' },
  { id: 2, enName: "It's Killing Time" },
  { id: 3, enName: 'Arcane Axiom' },
  { id: 4, enName: 'Escape Plan' },
  { id: 5, enName: 'Goliath' },
  { id: 6, enName: 'Tank Engine' },
  { id: 7, enName: 'Blade Waltz' },
  { id: 8, enName: 'Infernal Conduit' },
  { id: 9, enName: 'Mystic Punch' },
];
/** Words laid out from a phrase at (x, y), 12 px a letter, 10 px a space, 20 px high. */
const words = (text: string, x: number, y: number): OcrWord[] => {
  let at = x;
  return text.split(' ').map((t) => { const w = { t, x: at, y, w: t.length * 12, h: 20 }; at += w.w + 10; return w; });
};
const line = (...parts: [string, number, number][]): OcrLine => ({ words: parts.flatMap(([t, x, y]) => words(t, x, y)) });

describe('card reader matching (T404)', () => {
  it('names written alike match; apostrophes, case and OCR slips are forgiven', () => {
    expect(normalizeName("It’s Killing Time")).toBe('its killing time');
    expect(likeness('arcane axiom', 'arcane axiom')).toBe(1);
    expect(likeness('arcane axlom', 'arcane axiom')).toBeGreaterThan(0.9);
    expect(likeness('goliath', 'tank engine')).toBe(0);
  });

  it('three names read as one line split into columns and come back left to right', () => {
    const l = line(['With Haste', 300, 430], ["It's Killing Time", 700, 431], ['Arcane Axiom', 1100, 429]);
    expect(splitColumns([l]).map((p) => p.text)).toEqual(['With Haste', "It's Killing Time", 'Arcane Axiom']);
    expect(matchCards([l], LIST).map((h) => h.id)).toEqual([1, 2, 3]);
  });

  it('reads eight cards in two rows, top row first, and keeps at most eight', () => {
    const top = line(['Escape Plan', 100, 200], ['Goliath', 500, 200], ['Tank Engine', 900, 200], ['Blade Waltz', 1300, 200]);
    const bottom = line(['Infernal Conduit', 100, 600], ['Mystic Punch', 500, 600], ['With Haste', 900, 600], ['Arcane Axiom', 1300, 600]);
    expect(matchCards([bottom, top], LIST).map((h) => h.id)).toEqual([4, 5, 6, 7, 8, 9, 1, 3]);
    expect(matchCards([bottom, top], LIST, 3)).toHaveLength(3);
  });

  it('a name wrapped on two lines is joined; description text and category labels are not taken for names', () => {
    const lines = [
      line(['Infernal', 400, 420]),
      line(['Conduit', 405, 444]),
      line(['Speed', 420, 480]),
      line(['Your abilities burn enemies and reduce cooldowns', 300, 520]),
      line(['Arcane Axiom', 800, 430]),
    ];
    const hits = matchCards(lines, LIST);
    expect(hits.map((h) => h.id)).toEqual([8, 3]);
    expect(hits[0].text).toBe('Infernal Conduit');
  });

  it('a slip of one or two letters still reads; text unlike any name reads nothing', () => {
    expect(matchCards([line(['Arcane Axlom', 100, 100]), line(['Tank Englne', 500, 100])], LIST).map((h) => h.id)).toEqual([3, 6]);
    expect(matchCards([line(['Press TAB to see the scoreboard', 100, 100]), line(['Reroll', 600, 100])], LIST)).toEqual([]);
  });

  it('each card is read once, even when its name shows twice', () => {
    expect(matchCards([line(['Goliath', 100, 100]), line(['Goliath', 100, 700])], LIST).map((h) => h.id)).toEqual([5]);
  });
});

describe('screen title evidence', () => {
  const names = ['RISE', 'Deft', 'Zealot', 'Goliath', 'BONK!', 'Overflow', 'Tank Engine', 'Bread And Butter'];
  const pool = names.map((enName, id) => ({ enName, id }));
  const layout = { gameHeight: 1440, top: 144, centerX: 1200 };
  const scan = (lines: OcrLine[]) => matchCards(lines, pool, undefined, layout).map((h) => h.id);

  it('rejects exact names in chat, HUD, the scoreboard and uncorroborated rows', () => {
    expect(scan([
      line(['RISE', 150, 580], ['Deft', 550, 580], ['Zealot', 900, 580]),
      line(['Goliath', 200, 420], ['BONK!', 600, 425], ['Overflow', 950, 419]),
      line(['Tank Engine', 1050, 900]), line(['Damage', 100, 65]),
    ])).toEqual([]);
  });

  it('reads short exact titles but rejects near matches, body text, and category labels', () => {
    expect(scan([
      line(['RISE', 400, 430], ['Deft', 800, 430], ['Goliat', 1200, 430]),
      line(['Speed', 400, 470], ['Damage', 800, 470], ['Tank', 1200, 470]),
      line(['Zealot', 400, 530], ['BONK!', 800, 530], ['Overflow', 1200, 530]),
    ])).toEqual([0, 1]);
    for (const label of ['Damage', 'Utility', 'Speed', 'General', 'Resilience', 'Tank', 'Healing']) {
      expect(matchCards([line([label, 400, 430])], [{ id: 1, enName: label }])).toEqual([]);
    }
  });

  it('can rejoin an interrupted title on its row without taking an isolated copy lower on screen', () => {
    expect(scan([
      line(['Bread', 400, 430], ['And Butter', 522, 430]),
      line(['Utility', 485, 470]), line(['Bread And Butter', 1050, 916]),
    ])).toEqual([7]);
  });
  // Held-out frame 2026-12-04 (zoomed offer, titles at 0.45 of the screen): the title has no fixed height on screen;
  // its category label below is the proof. A lone name with no label (a tooltip's "Double Time") stays out.
  it('reads a labelled title wherever the offer sits, and not a lone name', () => {
    expect(scan([line(['Tank Engine', 400, 500]), line(['Resilience', 420, 545])])).toEqual([6]);
    expect(scan([line(['Tank Engine', 400, 900]), line(['Damage', 430, 945])])).toEqual([6]);
    expect(scan([line(['Tank Engine', 400, 500]), line(['Damaging an enemy champion with 2 separate Abilities', 300, 560])])).toEqual([]);
  });
  it('uses three centered titles and partial card copy when glare hides category labels', () => {
    expect(scan([
      line(['RISE', 642, 435], ['Deft', 1176, 435], ['Goliath', 1678, 435]),
      line(['Gain 100 Item', 530, 535]),
    ])).toEqual([0, 1, 3]);
    expect(scan([
      line(['RISE', 342, 435], ['Deft', 876, 435], ['Goliath', 1378, 435]),
      line(['Gain 100 Item', 230, 535]),
    ])).toEqual([]);
  });
});
