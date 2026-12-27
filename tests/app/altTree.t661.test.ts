// T661 (creators 12-27, texts only): a held card that turns one damage stat into the other (ADAPt: bonus AD → AP ×1.67; escAPADe: AP → bonus AD ×0.6), toward the build's own side,
// turns every item's stat; with a card that lets abilities crit held too (Jeweled Gauntlet, Jeweled Bracelet), crit is the caster's own stat: Infinity Edge comes in and crit fills to 100.
// The setting ALT_T661.turnAll (default false) lets the turning card alone turn every item.
import { afterEach, describe, expect, it } from 'vitest';
import { altBuild, ALT_T661 } from '../../src/app/altTree.js';
import { ALT_CARD_AT, ALT_CARDS, ALT_CHAMPS, ALT_CRITPCT, ALT_ITEMS } from '../../src/ai/altTreeData.js';

const idOf = (name: string) => Number(Object.keys(ALT_CARD_AT).find((i) => ALT_CARDS[ALT_CARD_AT[i]].n === name));
const champ = (name: string) => Number(Object.keys(ALT_CHAMPS).find((i) => ALT_CHAMPS[i].n === name));
const ADAPT = idOf('ADAPt'), ESCAPADE = idOf('escAPADe'), GAUNTLET = idOf('Jeweled Gauntlet'), BRACELET = idOf('Jeweled Bracelet'), TICKLE = idOf('Tickle Monster'), CRITICAL = idOf("It's Critical");
const crit = (items: string[], cards: number) => cards + items.reduce((s, n) => s + (ALT_CRITPCT[n] ?? 0), 0);
const critItems = (items: string[]) => items.filter((n) => (ALT_CRITPCT[n] ?? 0) > 0);

describe('a turning card with a card that lets abilities crit (T661)', () => {
  it('Veigar with ADAPt and Jeweled Gauntlet: an AP build that carries Infinity Edge, crit at 100 with the card counted', () => {
    for (const held of [[ADAPT, GAUNTLET], [GAUNTLET, ADAPT], [ADAPT, BRACELET]]) {
      const b = altBuild(champ('Veigar'), held)!;
      expect(b.side).toBe('AP');
      expect(b.items).toContain('Infinity Edge');
      expect(crit(b.items, 25)).toBeGreaterThanOrEqual(95);
      expect(crit(b.items, 25)).toBeLessThanOrEqual(100);
      // every crit item is an AD item whose AD the card turns into AP
      for (const n of critItems(b.items)) expect(ALT_ITEMS[n]).toContain('ad');
    }
  });
  it('the same for Brand and Karthus; Zed and Talon with escAPADe take the AD mirror', () => {
    for (const c of ['Brand', 'Karthus']) { const b = altBuild(champ(c), [ADAPT, GAUNTLET])!; expect(b.side).toBe('AP'); expect(b.items).toContain('Infinity Edge'); expect(crit(b.items, 25)).toBe(100); }
    for (const c of ['Zed', 'Talon']) { const b = altBuild(champ(c), [ESCAPADE, GAUNTLET])!; expect(b.side).toBe('AD'); expect(b.items).toContain('Infinity Edge'); expect(crit(b.items, 25)).toBe(100); }
  });
  it('Jeweled Gauntlet alone on a caster changes nothing: no crit item, no Infinity Edge (owner 12-20, Veigar)', () => {
    for (const c of ['Veigar', 'Brand', 'Lux']) for (const held of [[GAUNTLET], [BRACELET]]) { const b = altBuild(champ(c), held)!; expect(critItems(b.items)).toEqual([]); expect(b.items).not.toContain('Infinity Edge'); }
  });
  it('a kit that does not grow with what the card makes is not turned: Ashe with ADAPt and Jeweled Gauntlet keeps her AP build without crit items', () => {
    const b = altBuild(champ('Ashe'), [ADAPT, GAUNTLET])!;
    expect(b.side).toBe('AP');
    expect(critItems(b.items)).toEqual([]);
  });
  it('the turn counts only toward the build\'s side: escAPADe (AP → AD) with Jeweled Gauntlet on an AP build turns nothing, no Infinity Edge (review 12-27: Rammus, Teemo)', () => {
    for (const c of ['Rammus', 'Teemo', 'Blitzcrank']) { const b = altBuild(champ(c), [ESCAPADE, GAUNTLET])!; if (b.side === 'AP') { expect(b.items).not.toContain('Infinity Edge'); expect(b.items).not.toContain("Rabadon's Deathcap"); } }
  });
  it('Tickle Monster (AD → attack speed) is no AD↔AP turn: with Jeweled Gauntlet it forces no Infinity Edge on a mage, and alone it changes nothing against a crit carry', () => {
    const k = altBuild(champ('Katarina'), [TICKLE, GAUNTLET])!;
    expect(k.items).not.toContain('Infinity Edge');
    const a = altBuild(champ('Ashe'), [TICKLE])!;
    expect(crit(a.items, 0)).toBeGreaterThanOrEqual(95);
  });
  it('the percent-armor-penetration step stays physical: no Lord Dominik\'s Regards or Mortal Reminder in the AP crit build', () => {
    for (const c of ['Veigar', 'Brand', 'Karthus']) { const b = altBuild(champ(c), [ADAPT, GAUNTLET])!; expect(b.items).not.toContain("Lord Dominik's Regards"); expect(b.items).not.toContain('Mortal Reminder'); }
  });
});

describe('the setting: a turning card alone turns every item (T661, off by default)', () => {
  afterEach(() => { ALT_T661.turnAll = false; });
  it('off: a turning card alone changes nothing (Veigar with ADAPt keeps Archangel\'s Staff first); a card that turns nothing leaves every item', () => {
    expect(ALT_T661.turnAll).toBe(false);
    expect(altBuild(champ('Veigar'), [ADAPT])!.items[0]).toBe("Archangel's Staff");
    expect(altBuild(champ('Master Yi'), [ESCAPADE])!.items).not.toContain("Rabadon's Deathcap");
    for (const n of ['Soul Eater', "It's Critical"]) { const b = altBuild(champ('Veigar'), [idOf(n)])!; expect(b.items).not.toContain('Hubris'); expect(b.items).not.toContain('Infinity Edge'); }
  });
  it('on: ADAPt alone on a mage lets an AD item lead (its AD becomes AP); escAPADe alone on Master Yi makes Rabadon\'s Deathcap an AD item; the pair still carries Infinity Edge', () => {
    ALT_T661.turnAll = true;
    expect(altBuild(champ('Veigar'), [ADAPT])!.items).toContain('Hubris');
    const yi = altBuild(champ('Master Yi'), [ESCAPADE])!;
    expect(yi.side).toBe('AD');
    expect(yi.items).toContain("Rabadon's Deathcap");
    expect(altBuild(champ('Veigar'), [ADAPT, GAUNTLET])!.items).toContain('Infinity Edge');
    // the turn never counts against the side: ADAPt on an AD build (Tristana) leaves her crit at 100
    const t = altBuild(champ('Tristana'), [ADAPT])!; if (t.side === 'AD') expect(crit(t.items, 0)).toBeGreaterThanOrEqual(95);
  });
  it('on or off, a crit card with the turning card keeps the physical crit build whole where one swap can (Xin Zhao with escAPADe and It\'s Critical is the known one-swap limit)', () => {
    for (const on of [false, true]) { ALT_T661.turnAll = on; const b = altBuild(champ('Ashe'), [ESCAPADE, CRITICAL])!; expect(crit(b.items, 50)).toBeGreaterThanOrEqual(95); }
  });
});
