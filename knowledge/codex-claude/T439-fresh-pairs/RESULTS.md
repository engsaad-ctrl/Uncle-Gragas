# T439: new games and new creator notes into the tree (owner 2026-12-12 «هناك اقيام جديده وملخصات لصناع المحتوى جديدة، حللها واكمل تحسين للشجرة»)

## Declared before any result is read
- Games: every collected file, counted once by shareId (union3.mjs, scratchpad): 463,001 games. s = source file:
  0 mayhem-games.json, 1 12-na, 2 12, 3 12b, 4 12c, 5 12d, 6 12-na-msi-a.
- FRESH = s 5-6 (part d 90,911 + MSI NA 22,008 = 112,919 games). Never used to find, fit or check anything before (T431 and T437
  ran before part d was collected; MSI games came in on 12-12). TRAIN = s 0-4 (350,082).
- Team-fair priors fitted on TRAIN only (priors-train.json).
- Published builds = T431 out-lines (v0.1.223 onward).
- Source 1 again (T431 rules unchanged) on TRAIN, all ids: pairs.mjs logic copied as pairs3.mjs, only the split changed.
- Source 3 again: positive pair claims from the creator notes read since 12-09 (claims-2026-12-12-*.jsonl), same rules as T431
  source 3 (known champion, cards resolved, not both cards in one published build).
- Test: FRESH part a (even id) once; the kept ones (point above 0) on FRESH part b (odd id) once. Gate as T431: candidate interval
  above 0 and difference point above 0. Reported either way. Nothing goes into the app without the owner's word.

## Source 1 result (pairs3.mjs on TRAIN, all ids)
- 3,256,263 player rows; 83,328 champion pairs with 60+ holders; 15,940 at +4 or more; 6,388 linked; 5,139 new; 4,701 above the
  champion's builds -> 333 candidates on 167 champions (candidates-win.json).
- FRESH part a (once): candidate holders +6.55 [+5.08, +7.63] (5,840); existing builds +2.67 (132,334); difference +3.88 [+2.53, +5.00];
  within champion +3.68 [+2.33, +4.83]. 220 kept (point above 0).
- FRESH part b (once): candidate holders +7.67 [+6.14, +8.97] (4,327); existing +2.89 (119,585); difference +4.78 [+3.31, +6.17];
  within champion +4.58 [+2.98, +5.94]; existing without candidate holders +4.87 [+3.37, +6.27] -> PASS. 166 of 220 above 0 on b.
- Reading: on games collected after every earlier step (no leak through the published builds this time), players holding these
  pairs won about 4-5 points more (team-fair residual) than players of the current builds. Association, not proof of cause.

## Source 3 result (new creator notes)
- 618 claims read from 4 files (claims-2026-12-12-a..d); 198 positive pair claims, 158 resolved on a known champion -> 407 pairs,
  52 already in a published build, 6 already tested in T431 -> 338 candidates (candidates-creator.json).
- FRESH part a (once): holders +2.00 [-1.08, +4.52] (1,191); existing +2.96; difference -0.96 [-3.92, +1.57] -> FAIL. Not taken to
  part b. The new creator pairs do not beat the current builds (unlike T431 source 3, +2.6 on its part b).

## Old creator claims re-tested on 463,001 games (claims-test.mjs unchanged, priors-even on all3; claims-old-tested-463k.jsonl)
- Pair claims (signed): holds 11 -> 20, leans 11 -> 20, inconclusive 17 -> 40, reversed 0 -> 0, too few 154 -> 113.
- Card + item: holds 15 -> 32, leans 37 -> 33, reversed 3 -> 10. Single card: holds 448 -> 624, reversed 229 -> 402 (single-card
  praise stays weak: lesson 9). Item: holds 256 -> 361, reversed 130 -> 197.
- Lesson 7 holds with twice the judged pairs: creator pair explanations are on the data's side 40 of 80, never reversed.

## Codex review (codex-review.md, Verdict: Pass) and the follow-up, declared before running
- P2: pair holders vs current builds does not show the pair's own value. Added (pairs4.mjs): pair holders minus holders of exactly one
  card of a candidate pair, same champion (vsOneCardWithin, interval by game). Run on the 220 kept pairs, FRESH part b: a second look
  at part b, stated.
- P2: the theme filter and the 2-per-champion cap drop pairs. Codex proposals, each found on TRAIN only:
  R1+R2 directed dot and move_speed links (EXTRA_LINK=dot,move_speed), R3 up to 2 more pairs per champion with 100+ holders (CAP=4).
  Codex also picked 31 near-miss pairs by card text and kit (codex-pairs.json).
- The new pairs (not in the 333) are tested like source 1: FRESH part a once, the kept ones on FRESH part b once, same gate.
  FRESH was used once before for other pairs; these pairs were chosen without it.

## Codex review (codex-review.md, Verdict: Pass) and the follow-up, declared before running
- P2: pair holders vs current builds does not show the pair's own value. Added (pairs4.mjs): pair holders minus holders of exactly one
  card of a candidate pair, same champion (vsOneCardWithin, interval by game). Run on the 220 kept pairs, FRESH part b: a second look
  at part b, stated.
- P2: the theme filter and the 2-per-champion cap drop pairs. Codex proposals, each found on TRAIN only:
  R1+R2 directed dot and move_speed links (EXTRA_LINK=dot,move_speed), R3 up to 2 more pairs per champion with 100+ holders (CAP=4).
  Codex also picked 31 near-miss pairs by card text and kit (codex-pairs.json, codex-pairs.mjs).
- The new pairs (not in the 333) are tested like source 1: FRESH part a once, the kept ones on FRESH part b once, same gate.
  FRESH was used once before for other pairs; these pairs were chosen without it.

## Follow-up results
- R1+R2 (dot, move_speed links) add 1 pair only; R3 (cap 4, 100+ holders) adds 293. 294 rule pairs (candidates-rules.json).
  Part a: holders +5.68 [+4.57, +6.53]; difference +3.04 [+1.94, +3.95]; 196 kept. Part b (once): difference +3.00 [+1.82, +4.08];
  within champion +2.97 [+1.83, +4.12]; vs one card +3.45 [+2.26, +4.63] -> PASS. 141 above 0 on both parts.
- Codex's 31 pairs: part a difference +3.74 [+1.41, +5.66]; 25 kept. Part b (once): difference +3.13 [+0.49, +5.41]; within champion
  +2.68 [0.00, +5.13]; vs one card +4.93 [+2.24, +7.30] -> PASS. 21 above 0 on both parts.
- Codex P2 on the 220 source-1 pairs (part b, second look): pair holders minus one-card holders, same champion, +4.68 [+3.15, +6.04].
  The pair beats holding one of its cards, so the gain is not only one strong card.
- pairs-strong-both-parts.json: the pairs above 0 on both FRESH parts (source 1 166, rules 141, Codex 21).

## Stage 1 in the app (owner «اعتمد», 2026-12-12), declared before any app number
- Published builds are T431 out/ (patch-membership.mjs check: the repo tree's card membership equals out/ for every champion; out-lines
  lacks T431's 547 stage-1 additions). Note: the pair search above used out-lines as "published", so 83 of the 328 pairs were already
  together in an out/ build; they add nothing.
- add-missing-t439.mjs (T431 add-missing, pair list = pairs-strong-both-parts.json) on out/: 423 cards added on 139 champions,
  19 skipped by T423 rules, 14 pairs need a new line (not done). patch-membership.mjs writes only the line membership of those
  cards (apply-builds' rule), nothing else: 592 memberships, 61 new card rows (base 50, no text).
- Apps: base = HEAD (bece3d2) src, new = HEAD + patched tree; both keep HEAD's LINE_STRENGTH (fitted before FRESH existed).
- Checks on FRESH odd ids (fresh.json, s 5-6): part a, then part b once. Gates as T431 stage 1:
  1. app-compare.mjs: item match of the shown line, new - base interval's upper end >= 0 after 1 and 4 cards.
  2. validate-fresh.mjs (T437): on-line minus off-line win gap, new - base interval's upper end >= 0.
  Reported: line holds a held card share.

## Stage 1 results (FRESH odd ids)
- Part a: items +0.01 [+0.01, +0.02] / +0.01 / +0.01 [-0.00, +0.01] after 1/2/4 cards (no loss); line holds a held card 28.6->29.9,
  47.1->49.0, 67.0->69.0%. Win gap base +0.76, new +0.75, new - base -0.01 [-0.09, +0.08] PASS; shown line changed 2.3%.
- Part b (once): items +0.01 [+0.01, +0.02] / +0.01 / +0.01 [-0.00, +0.01] (no loss); line holds a held card 28.6->29.9,
  46.9->48.8, 67.0->68.9%. Win gap base +1.02 [+0.52, +1.45], new +1.02 [+0.53, +1.46], new - base -0.00 [-0.09, +0.08] PASS;
  shown line changed 2.2%.
- Reading: as in T431 stage 1, the shown line follows the player's cards about 2 points more often, items and win gap unchanged.
  The pairs' own win edge (+3 to +5 for their holders) is not a measured app win gain. FRESH part d games (16.23 and 16.24) were also
  the material of the pair test, so these checks reuse FRESH (stated).

## Codex review 2 (codex-review2.md, Verdict: Fix) and what was done
- P1 Hecarim Ultimate Awakening on a Back To Basics line; Varus Draw Your Sword on a Runaan's line: not added.
- P2 quest cards without their items on the line (Wooglet's Witchcap without Zhonya's, Icathia's Fall without Sunfire/Hollow
  Radiance, Ultra Hydra without a Hydra): not added. All 26 listed rows are skipped (codex-skips.json; 30 log rows).
- P2 kind rule now reads the tree's own line items (18 lines moved after T431); no membership changed by it.
- P2 wording: the item and win checks "reach 0" (gates passed); they do not prove "no loss". Line-holds-a-held-card uses each app's
  own membership, so it rises with any addition (+1.1 to +1.8 points); the shown line changed for 2.2%.
- P3 "already together" pairs can still add a card to another line of the champion (43 additions); header wording fixed.
- Result after the fix: 394 cards on 134 champions (554 memberships, 56 new card rows), 15 pairs need a new line (not done).
  Checks rerun (second look at both parts): items +0.01 [+0.01, +0.02] / +0.01 / +0.00 [-0.00, +0.01] after 1/2/4 cards on both
  parts; win gap new - base -0.01 [-0.10, +0.07] (a), -0.00 [-0.09, +0.08] (b): PASS. tsc clean, tests pass.
