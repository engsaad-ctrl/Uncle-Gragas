// T488 (owner 2026-12-15 «كمل مع كوديكس وطبّق الدمج», Codex T487 round 2 and T488 review): the offered cards ranked by the tree fit and
// a table of our games together. D(c,H,x) = champion x card residual win + held-card pair lifts (TRAIN only, shrunk); score =
// (zTree + zTable) / 2 with frozen per-pick constants. The tree still makes the builds, lines, items and reasons; only the offer order,
// its numbers and one part line «تعديل من نتائج مبارياتنا» change.
import { HYBRID_DATA as HD } from "../ai/augmentHybridData.js";
import { altTreeOn, FIT_T, WIN_BETA, type TreeFit } from "./augmentTree.js";

const fine = (v: unknown) => typeof v === "number" && Number.isFinite(v);
/** The shipped data is whole: 4 picks of finite constants with positive spreads, 101 rising quantiles and 4 win slopes. Else the tree alone. */
const VALID = HD.norm?.length === 4 && HD.norm.every((n) => fine(n.T[0]) && fine(n.D[0]) && n.T[1] > 0 && n.D[1] > 0)
  && HD.q?.length === 4 && HD.q.every((q) => q.length === 101 && q.every((v, i) => fine(v) && (i === 0 || v >= q[i - 1])))
  && HD.winBeta?.length === 4 && HD.winBeta.every((b) => fine(b) && b > 0);
// T492 (owner 2026-12-15 «ايوه رجعه للشجرة»): off. The hybrid raised win association (+0.0055 on unseen games) but pushed general cards up
// and agreed with the owner's own picks less (21 of 37 against the tree's 29). The offers follow the tree alone again.
export const HYBRID = { on: false };
const active = () => HYBRID.on && VALID;
/** The scorer behind the shown numbers, saved with each logged offer. */
export const hybridScorer = () => (active() ? HD.version : "tree");
/** Win points per fit point for offerWinChance: refitted for the hybrid (out-of-fold on TRAIN), the tree's own without it. */
export const hybridBeta = (): readonly number[] => (active() ? HD.winBeta : WIN_BETA);
const canon = (id: number) => HD.twin[String(id)] ?? id;
/** The cards he holds as the table counts them (as its generator does): no granted 3176, canonical, first occurrence, at most 4. */
const heldIds = (held: readonly number[]) => [...new Set(held.filter((h) => h !== 3176).map(canon))].slice(0, 4);
/** The table value of card x for this champion after the held cards, or undefined when the table never saw the card. */
export function tableValue(champion: number, held: readonly number[], x: number): number | undefined {
  const c = canon(x), g = HD.G[String(c)];
  if (g === undefined) return undefined;
  const base = HD.C[`${champion}|${c}`] ?? g;
  return heldIds(held).reduce((s, h) => s + (HD.P[`${h}|${c}`] ?? 0), base);
}
/** Games behind the champion x card value (0 when the card is only known overall). */
export const tableGames = (champion: number, x: number) => HD.N[`${champion}|${canon(x)}`] ?? 0;
/** The hybrid score of one card: (zTree + zTable) / 2; the tree alone when the table never saw the card. */
export function hybridScore(champion: number, held: readonly number[], x: number, treeFit: number): number {
  const n = HD.norm[Math.min(3, heldIds(held).length)];
  const zt = (treeFit - n.T[0]) / n.T[1], d = tableValue(champion, held, x);
  return d === undefined ? zt : (zt + (d - n.D[0]) / n.D[1]) / 2;
}
/** Lower-bin percentile (the highest of 0-100 whose quantile the score reaches) among the cards players took at this pick in our games.
 *  Not shown yet: the display that uses it waits for the owner's preview. */
export function hybridPercentile(score: number, held: readonly number[]): number {
  const q = HD.q[Math.min(3, heldIds(held).length)]; let i = 0;
  while (i < 100 && q[i + 1] <= score) i++;
  return i;
}
/** Tree penalties that mark a card that cannot work for this champion (Codex review P2): our games may not lift it. */
const HARD = new Set(["بطلك بلا مانا", "شرطها لا تحققه مهارات بطلك"]);
/** The offer as fitOffer gave it, re-ordered by the hybrid score. fit becomes the hybrid on the tree fit scale (mean + sd x score), so the
 *  win bar (with hybridBeta), best mark and bar follow it; the change shows as its own part. Switched off or bad data: unchanged. */
export function hybridOffer(champion: number | undefined, fits: readonly TreeFit[], held: readonly number[]): TreeFit[] {
  if (altTreeOn()) return [...fits]; // T545: the alternate tree adds nothing made from games
  if (!active() || champion === undefined || !fits.length) return [...fits];
  const n = HD.norm[Math.min(3, heldIds(held).length)];
  const rows = fits.map((f) => {
    const zt = (f.fit - n.T[0]) / n.T[1], hard = f.parts.some((p) => p.n < 0 && HARD.has(p.t));
    const s = hybridScore(champion, held, f.id, f.fit), fit = n.T[0] + n.T[1] * (hard ? Math.min(s, zt) : s), d = fit - f.fit;
    return { ...f, fit, parts: d !== 0 ? [...f.parts, { n: d, t: "تعديل من نتائج مبارياتنا" }] : f.parts };
  });
  const top = Math.max(...rows.map((r) => r.fit)), e = rows.map((r) => Math.exp((r.fit - top) / FIT_T)), z = e.reduce((s, v) => s + v, 0);
  rows.forEach((r, i) => { r.pct = Math.round((100 * e[i]) / z); });
  return rows.sort((x, y) => y.fit - x.fit);
}
