import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HYBRID_DATA } from "../../src/ai/augmentHybridData.js";
import { HYBRID, hybridBeta, hybridOffer, hybridPercentile, hybridScore, hybridScorer, tableValue } from "../../src/app/augmentHybrid.js";
import { WIN_BETA, buildLine, fitOffer, shownParts } from "../../src/app/augmentTree.js";
import { AUGMENT_TREES, DIRECTION_TWIN } from "../../src/ai/augmentTreesData.js";

// T488: the offer is ranked by the tree and the table of our games together; the tree alone decides builds.
const champs = Object.keys(AUGMENT_TREES).map(Number);
const offerOf = (c: number, from: number) => Object.keys(AUGMENT_TREES[String(c)].a).map(Number).slice(from, from + 3);
const off = <T>(f: () => T): T => { const was = HYBRID.on; HYBRID.on = false; try { return f(); } finally { HYBRID.on = was; } };
describe("T492 the offers follow the tree alone by default", () => {
  it("the hybrid is switched off and the scorer says tree", () => {
    expect(HYBRID.on).toBe(false);
    expect(hybridScorer()).toBe("tree");
    expect(hybridBeta()).toBe(WIN_BETA);
    const c = champs[0], fits = fitOffer(AUGMENT_TREES[String(c)], offerOf(c, 0), []);
    expect(hybridOffer(c, fits, [])).toEqual(fits);
  });
});
describe("T488 hybrid offer", () => {
  beforeAll(() => { HYBRID.on = true; });
  afterAll(() => { HYBRID.on = false; });
  it("built from TRAIN only, with whole frozen constants", () => {
    expect(HYBRID_DATA.trainGames).toBeGreaterThan(400000);
    expect(HYBRID_DATA.trainHash).toMatch(/^[0-9a-f]{16}$/);
    expect(HYBRID_DATA.norm).toHaveLength(4);
    expect(HYBRID_DATA.q.every((q) => q.length === 101 && q.every((v, i) => i === 0 || v >= q[i - 1]))).toBe(true);
    expect(HYBRID_DATA.winBeta.every((b) => b > 0)).toBe(true);
    expect(hybridScorer()).toBe(HYBRID_DATA.version);
  });
  it("its twin ids agree with the tree's", () => {
    for (const [id, c] of Object.entries(DIRECTION_TWIN)) if (HYBRID_DATA.twin[id] !== undefined) expect(HYBRID_DATA.twin[id]).toBe(c);
  });
  it("orders by the hybrid and keeps the parts adding up to the fit, also after rounding, on every champion", () => {
    for (const c of champs) for (const held of [[], offerOf(c, 3).slice(0, 2)]) {
      const fits = hybridOffer(c, fitOffer(AUGMENT_TREES[String(c)], offerOf(c, 0), held), held);
      for (let i = 1; i < fits.length; i++) expect(fits[i - 1].fit).toBeGreaterThanOrEqual(fits[i].fit);
      for (const f of fits) { expect(f.parts.reduce((s, p) => s + p.n, 0)).toBeCloseTo(f.fit, 6); const sp = shownParts(f.parts); expect(sp.parts.reduce((s, p) => s + p.n, 0)).toBe(sp.total); }
    }
  });
  it("never changes the build line or its items", () => {
    for (const c of champs) { const t = AUGMENT_TREES[String(c)], held = offerOf(c, 0).slice(0, 2);
      const before = off(() => JSON.stringify(buildLine(t, held) ?? null)); hybridOffer(c, fitOffer(t, offerOf(c, 3), held), held);
      expect(JSON.stringify(buildLine(t, held) ?? null)).toBe(before); }
  });
  it("a card the table never saw keeps the tree alone", () => {
    expect(tableValue(236, [], 999999)).toBeUndefined();
    const n = HYBRID_DATA.norm[0];
    expect(hybridScore(236, [], 999999, 70)).toBeCloseTo((70 - n.T[0]) / n.T[1], 9);
  });
  it("a hard tree penalty is never lifted by our games", () => {
    const n = HYBRID_DATA.norm[0], c = 236, tree = AUGMENT_TREES[String(c)];
    const best = Object.keys(HYBRID_DATA.C).filter((k) => k.startsWith(c + "|")).sort((a, b) => HYBRID_DATA.C[b] - HYBRID_DATA.C[a])[0];
    const x = Number(best.split("|")[1]);
    const f = { ...fitOffer(tree, [x], [])[0] }; f.parts = [...f.parts, { n: -40, t: "بطلك بلا مانا" }]; f.fit -= 40;
    const [h] = hybridOffer(c, [f], []);
    expect(h.fit).toBeLessThanOrEqual(f.fit + 1e-9);
    expect(n.T[1]).toBeGreaterThan(0);
  });
  it("switched off gives the tree order, the tree slope and the tree scorer", () => {
    const tree = AUGMENT_TREES["236"], tf = fitOffer(tree, offerOf(236, 0), []);
    off(() => { expect(hybridOffer(236, tf, [])).toEqual(tf); expect(hybridBeta()).toBe(WIN_BETA); expect(hybridScorer()).toBe("tree"); });
  });
  it("percentile is 0-100 and grows with the score", () => {
    expect(hybridPercentile(-99, [])).toBe(0);
    expect(hybridPercentile(99, [])).toBe(100);
    expect(hybridPercentile(0.5, [])).toBeGreaterThanOrEqual(hybridPercentile(-0.5, []));
  });
});
