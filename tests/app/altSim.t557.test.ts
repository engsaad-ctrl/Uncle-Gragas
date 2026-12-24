import { afterEach, describe, expect, it } from 'vitest';
import { fitOffer, setAltTree } from '../../src/app/augmentTree.js';
import { altFit, altSimShift, ALT_SIM_STEP, ALT_SIM_TIE } from '../../src/app/altTree.js';
import { ALT_CARD_AT, ALT_CHAMPS } from '../../src/ai/altTreeData.js';
import { ALT_SIM } from '../../src/ai/altSimData.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';

// One id per text card, so two ids of one card never meet in an offer.
const REP = new Map<number, number>();
for (const [id, i] of Object.entries(ALT_CARD_AT)) if (!REP.has(i)) REP.set(i, Number(id));
const champions = Object.keys(ALT_SIM).map(Number).filter((c) => ALT_CHAMPS[String(c)] && AUGMENT_TREES[String(c)]);
const value = (c: number, id: number) => ALT_SIM[String(c)]![String(ALT_CARD_AT[String(id)])]!;
const live = (c: number, id: number) => { const a = altFit(c, id); return !a.dead && a.champion >= 0; };
const knownOf = (c: number) => Object.keys(ALT_SIM[String(c)]!).map((i) => REP.get(Number(i))!).filter((id) => live(c, id));
const unknownOf = (c: number) => [...REP.entries()].filter(([i]) => ALT_SIM[String(c)]![String(i)] === undefined).map(([, id]) => id);
const inside = (n: number) => n > 10 && n < 100;

describe('the simulator orders the cards it knows inside a first alternate offer (T557)', () => {
  afterEach(() => setAltTree(false));

  it('moves nothing with fewer than two known cards, or once a card is held', () => {
    for (const c of champions.slice(0, 40)) {
      const k = knownOf(c), u = unknownOf(c);
      expect(altSimShift(c, []).size).toBe(0);
      if (k.length) expect(altSimShift(c, [k[0]!]).size).toBe(0);
      if (k.length && u.length >= 2) expect(altSimShift(c, [k[0]!, u[0]!, u[1]!]).size).toBe(0);
      if (k.length >= 3) expect(altSimShift(c, [k[0]!, k[1]!], [k[2]!]).size).toBe(0);
    }
    expect(altSimShift(undefined, [1001, 1002]).size).toBe(0);
  });

  it('puts two known cards in the simulator order, one step apart, around the mean of their text numbers', () => {
    let apart = 0, tied = 0;
    for (const c of champions) {
      const k = knownOf(c);
      for (let i = 0; i + 1 < k.length && i < 12; i += 2) {
        const a = k[i]!, b = k[i + 1]!, s = altSimShift(c, [a, b]), fa = altFit(c, a).fit, fb = altFit(c, b).fit;
        const na = fa + s.get(a)!, nb = fb + s.get(b)!, gap = value(c, a) - value(c, b);
        if (!inside(na) || !inside(nb)) continue;
        expect(Math.abs((na + nb) / 2 - (fa + fb) / 2)).toBeLessThanOrEqual(0.5);   // the level stays the texts'
        if (Math.abs(gap) >= ALT_SIM_TIE) { expect(na - nb).toBe(Math.sign(gap) * ALT_SIM_STEP); apart++; }
        else { expect(na).toBe(nb); tied++; }                                       // closer than the simulator's own minimum gap
      }
    }
    expect(apart).toBeGreaterThan(500);
    expect(tied).toBeGreaterThan(10);
  });

  it('puts three known cards one step apart each, whatever the size of the simulator gaps', () => {
    let checked = 0;
    for (const c of champions) {
      const k = knownOf(c).sort((x, y) => value(c, x) - value(c, y));
      if (k.length < 9) continue;
      const offer = [k[0]!, k[Math.floor(k.length / 2)]!, k[k.length - 1]!];
      if (value(c, offer[1]!) - value(c, offer[0]!) < ALT_SIM_TIE || value(c, offer[2]!) - value(c, offer[1]!) < ALT_SIM_TIE) continue;
      const s = altSimShift(c, [offer[2]!, offer[0]!, offer[1]!]), n = offer.map((id) => altFit(c, id).fit + s.get(id)!);
      if (!n.every(inside)) continue;
      expect(n[1]! - n[0]!).toBe(ALT_SIM_STEP);
      expect(n[2]! - n[1]!).toBe(ALT_SIM_STEP);
      checked++;
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('gives two ids of one card one number, in any order, and repeated ids too', () => {
    const twins = new Map<number, number[]>();
    for (const [id, i] of Object.entries(ALT_CARD_AT)) twins.set(i, [...(twins.get(i) ?? []), Number(id)]);
    let checked = 0;
    for (const c of champions.slice(0, 30)) { const known = knownOf(c); for (const ids of twins.values()) {
      if (ids.length < 2 || ALT_SIM[String(c)]![String(ALT_CARD_AT[String(ids[0])])] === undefined || !live(c, ids[0]!)) continue;
      const other = known.find((id) => ALT_CARD_AT[String(id)] !== ALT_CARD_AT[String(ids[0])]);
      if (other === undefined) continue;
      for (const offer of [[ids[0]!, ids[1]!, other], [ids[1]!, other, ids[0]!], [ids[0]!, ids[0]!, other]]) {
        const s = altSimShift(c, offer);
        for (const id of offer) expect(s.has(id)).toBe(true);
        const n = offer.filter((id) => id !== other).map((id) => altFit(c, id).fit + s.get(id)!);
        expect(new Set(n).size).toBe(1);
        expect(s.has(other)).toBe(true);
      }
      checked++;
    } }
    expect(checked).toBeGreaterThan(50);
  });

  it('leaves a card whose ability the player named on the texts, and does not let it move the others', () => {
    for (const c of champions.slice(0, 40)) {
      const k = knownOf(c);
      if (k.length < 3) continue;
      expect(altSimShift(c, [k[0]!, k[1]!], [], { [k[0]!]: 'W' }).size).toBe(0);
      const s = altSimShift(c, [k[0]!, k[1]!, k[2]!], [], { [k[0]!]: 'W' }), plain = altSimShift(c, [k[1]!, k[2]!]);
      expect(s.has(k[0]!)).toBe(false);
      expect([...s]).toEqual([...plain]);
    }
  });

  it('keeps a clear gap at the two ends of a chain of near-ties', () => {
    let chains = 0;
    for (const c of champions) {
      const k = knownOf(c).sort((x, y) => value(c, x) - value(c, y));
      for (let i = 0; i + 2 < k.length; i++) {
        const [a, b, d] = [k[i]!, k[i + 1]!, k[i + 2]!];
        if (value(c, b) - value(c, a) >= ALT_SIM_TIE || value(c, d) - value(c, b) >= ALT_SIM_TIE || value(c, d) - value(c, a) < ALT_SIM_TIE) continue;
        for (const offer of [[a, b, d], [d, a, b], [b, d, a]]) {
          const s = altSimShift(c, offer), n = (id: number) => altFit(c, id).fit + s.get(id)!;
          if (![a, b, d].every((id) => inside(n(id)))) continue;
          expect(n(a)).toBe(n(b));                       // under the minimum gap: one place
          expect(n(d) - n(a)).toBe(ALT_SIM_STEP);        // the ends are a clear gap apart: two places
          chains++;
        }
        break;
      }
    }
    expect(chains).toBeGreaterThan(60);
  });

  it('never lifts a card the texts call unsuited to the champion: it keeps its text number and moves nobody', () => {
    let checked = 0;
    for (const c of champions) {
      const bad = Object.keys(ALT_SIM[String(c)]!).map((i) => REP.get(Number(i))!).find((id) => { const a = altFit(c, id); return !a.dead && a.champion < 0; }), k = knownOf(c);
      if (bad === undefined || k.length < 2) continue;
      const s = altSimShift(c, [bad, k[0]!, k[1]!]);
      expect(s.has(bad)).toBe(false);
      expect([...s]).toEqual([...altSimShift(c, [k[0]!, k[1]!])]);
      expect(altSimShift(c, [bad, k[0]!]).size).toBe(0);
      checked++;
    }
    expect(checked).toBeGreaterThan(100);
  });

  // Fixed cases, read from the built copy on 2026-12-23 (Codex S6 review 2). Garen 86, Ahri 103, Twitch 29, Malzahar 90.
  const shown = (c: number, ids: number[], keys: Partial<Record<number, 'Q' | 'W' | 'E'>> = {}) => {
    setAltTree(true);
    const rows = fitOffer(AUGMENT_TREES[String(c)]!, ids, [], undefined, { champion: c, keys });
    setAltTree(false);
    return ids.map((id) => rows.find((r) => r.id === id)!.fit);
  };

  it('fixed: a named ability is judged by the texts for that ability and moves nobody', () => {
    expect(shown(86, [2116, 1036])).toEqual([62, 68]);
    expect(shown(86, [2116, 1036], { 2116: 'W' })).toEqual([8, 62]);   // W makes 2116 dead; 1036 keeps its text 62
  });

  it('fixed: two ids of one card show one number in any order; naming an ability on one leaves both to the texts', () => {
    expect(shown(86, [22, 1022, 1007])).toEqual([63, 63, 57]);
    expect(shown(86, [1022, 22, 1007])).toEqual([63, 63, 57]);
    expect(shown(86, [22, 22, 1007])).toEqual([63, 63, 57]);
    expect(shown(86, [22, 1022, 1007], { 22: 'W' })).toEqual([66, 66, 53]);
  });

  it('fixed: a chain of near-ties keeps its clear end gap in every order (values 59, 65, 70)', () => {
    expect(shown(103, [1045, 1335, 2087])).toEqual([57, 57, 63]);
    expect(shown(103, [2087, 1045, 1335])).toEqual([63, 57, 57]);
    expect(shown(103, [1335, 2087, 1045])).toEqual([57, 63, 57]);
    expect(shown(103, [1030, 1048])).toEqual([58, 64]);                // exactly the minimum gap (115, 125): two places
  });

  it('fixed: cards the texts call unsuited stay on the texts, also when that empties the group', () => {
    expect(shown(103, [1001, 1041, 1134])).toEqual([38, 42, 30]);      // all three unsuited: nothing moves
    expect(shown(103, [1041, 1006, 2098])).toEqual([42, 53, 62]);      // one suited card left: no group
    expect(shown(103, [1041, 1388, 1045])).toEqual([42, 70, 64]);      // Goliath stays 42 on Ahri; the two others take the order
  });

  it('fixed: a fractional champion part leaves no fraction on a moved card, and its words stay the texts judgement', () => {
    expect(shown(29, [1206, 22])).toEqual([56, 62]);
    expect(shown(90, [1205, 37])).toEqual([57, 51]);
    setAltTree(true);
    const rows = fitOffer(AUGMENT_TREES['90']!, [1205, 37], []);
    setAltTree(false);
    for (const r of rows) {
      expect(r.parts.reduce((x, p) => x + p.n, 0)).toBe(r.fit);
      expect(r.parts.some((p) => p.t === 'لا تناسب مهارات بطلك')).toBe(false);   // both suit by the texts, whatever their place
    }
  });

  it('keeps every number between 10 and 100 and never moves the level by more than rounding', () => {
    let checked = 0;
    for (const c of champions.slice(0, 60)) {
      const fits = new Map(knownOf(c).map((id) => [id, altFit(c, id).fit])), k = [...fits.keys()].sort((x, y) => fits.get(y)! - fits.get(x)!);
      for (const offer of [k.slice(0, 3), k.slice(-3)]) {
        if (offer.length < 3) continue;
        const s = altSimShift(c, offer), n = offer.map((id) => altFit(c, id).fit + (s.get(id) ?? 0));
        for (const x of n) { expect(x).toBeGreaterThanOrEqual(10); expect(x).toBeLessThanOrEqual(100); }
        if (n.every(inside)) expect(Math.abs(n.reduce((a, b) => a + b, 0) - offer.reduce((a, id) => a + altFit(c, id).fit, 0))).toBeLessThanOrEqual(1.5);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it('leaves a card it does not know, and a dead card, on the text number', () => {
    for (const c of champions.slice(0, 60)) {
      const k = knownOf(c), u = unknownOf(c);
      if (k.length < 2 || !u.length) continue;
      const s = altSimShift(c, [k[0]!, k[1]!, u[0]!]);
      expect(s.has(u[0]!)).toBe(false);
      expect(s.size).toBe(2);
    }
    for (const c of champions) {
      const dead = [...REP.values()].find((id) => altFit(c, id).dead), k = knownOf(c);
      if (dead === undefined || k.length < 2) continue;
      expect(altSimShift(c, [dead, k[0]!, k[1]!]).has(dead)).toBe(false);
    }
  });

  it('shows in the alternate first offer only: the offer adds up, a held card switches it off, the main tree does not move', () => {
    let moved = 0;
    for (const c of champions.slice(0, 50)) {
      const k = knownOf(c);
      if (k.length < 4) continue;
      const offer = k.slice(0, 3), tree = AUGMENT_TREES[String(c)]!;
      const main = JSON.stringify(fitOffer(tree, offer, []));
      setAltTree(true);
      const rows = fitOffer(tree, offer, []), later = fitOffer(tree, offer, [k[3]!]), s = altSimShift(c, offer);
      setAltTree(false);
      for (const r of rows) {
        expect(r.fit).toBe(r.parts.reduce((x, p) => x + p.n, 0));
        expect(r.fit).toBe(altFit(c, r.id).fit + (s.get(r.id) ?? 0));
        if (s.has(r.id)) expect(Number.isInteger(r.fit)).toBe(true);
        if (s.get(r.id)) moved++;
      }
      for (const r of later) expect(r.fit).toBe(altFit(c, r.id, [k[3]!]).fit);
      expect(JSON.stringify(fitOffer(tree, offer, []))).toBe(main);
    }
    expect(moved).toBeGreaterThan(20);
  });
});
