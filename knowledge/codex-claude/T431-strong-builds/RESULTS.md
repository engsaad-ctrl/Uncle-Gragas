# T431: new strong builds (owner «نعم انتقل», 2026-12-08; method agreed 12-07)

Method agreed 12-07: candidates from the data -> logic check (cards that multiply, items that follow them, game rules) -> win test on
games they were not found on -> the owner judges one build at a time. Past lesson: damage standouts did not win more (standout sets
1-7), so candidates are found by team-fair win directly, not by damage.

## Declared before any candidate is seen
- Material: all2.json. Players with 3+ finished non-boot items. Team-fair residual win dw = win - mean win of the player's group
  (champion, finished-item count, enemy frontline count, team-prior tier; test-items.mjs grouping), groups formed inside each split.
- Find (EVEN ids only), per champion, card pairs (twin ids as one card):
  n >= 60 holders, shrunk win = sum(dw) / (n + 50) >= +4 points;
  logic: the two cards share a linking theme (card-mechanics.json gives/uses; link-mechanisms.md themes that link:
  ult, crit_chance, on_hit, resists, heal, ability_haste, shield, abilities, dash, gold_items, size, attack_speed, ap, basic_attacks,
  omnivamp, ad, health) or one gives what the other uses (same list); not one AP and one AD card (CARD_KIND);
  new: not both cards in one existing build of the champion (T423 out = published builds);
  stronger: shrunk win above the champion's existing builds' holders (2+ of a build's cards, same split, pooled).
  At most 2 per champion (highest shrunk win), sharing at most 1 card.
- Test on ODD ids. Part a (floor(id/2) even) once: each candidate's holders' mean dw; kept when above 0. Part b (the rest) once, on the
  kept candidates: pooled mean dw of candidate holders, and candidate minus the same champions' existing builds' holders (each player
  once per side), 95% interval by game (400 resamples, mulberry32). PASS when the candidate interval is above 0 and the difference's
  point is above 0. Reported either way.
- Then (only for passing candidates): items and support cards from even-id holders, T423 rules, preview; the owner judges one at a time.
  Nothing goes into the app without his word.

## Result 1
- Find (even ids, 914,700 players): 8,891 champion pairs with 60+ holders; 2,001 at +4 or more; 1,079 linked by a theme; 1,078 not
  AP+AD; 670 new (not both in one published build); 407 above the champion's existing builds -> 141 candidates on 81 champions
  (at most 2 each).
- Part a (once): candidate holders +5.33 [+3.96, +6.41] (6,073 players); existing builds' holders on the same champions +3.12
  (72,993); difference +2.22 [+0.95, +3.27]. 107 candidates kept (point above 0).
- Part b (once, never seen before): candidate holders +4.98 [+3.62, +6.21] (4,906); existing +3.19 (63,280); difference +1.78
  [+0.52, +3.15] -> PASS. 78 of the 107 are above 0 on part b too.
- Reading: players holding these new card pairs won about 1.8 points more than players of the current builds on games never used to
  find them. Association (who takes these cards), not proof the cards cause it; per pair the numbers are small (about 45 players each
  on part b) and noisy, so the pooled number is the evidence.

## Builds (declared before they are made)
- For the 78 pairs above 0 on both parts, make-builds.mjs (header) writes a full build from EVEN-id holders only: items, boots,
  up to 4 support cards; every build must break no T423 rule. Then the owner sees them one at a time (best on both parts first).

## Builds result
- builds.json: 78 builds, 0 rule breaks (support Upgrade cards whose item is missing are skipped; first run had 3 such breaks).
- Seen when comparing with the published builds: 75 of 78 are an existing build of the champion (same kind, one of the pair's cards
  already in it, 4+ of the same 5 items) plus the pair's other card. Only 3 are new lines (Ezreal Jeweled Gauntlet + BEES!!!, Varus
  Jeweled Gauntlet + BEES!!!, Malzahar Witchful Thinking + Phenomenal Evil). So the finding is mostly "a strong card missing from a
  build", not new builds; as new lines the 75 would be item twins (T430).
- In the app a build's cards are its line membership (fitOffer: +LINE_STEP per held card of the line, no off-line drop), so adding the
  missing card to its build is the matching change. Waiting for Codex and the owner before any app step.

## Codex review (codex-review.md, "Fix") and what was done
- P1 the published builds came through T420's weak-build screen whose baseline saw all ids, so part b reached T431's "new" and
  "existing" sets indirectly: "never seen before" is withdrawn -> part b was not used to find or keep any pair (indirect leak stated).
- P1 the 78 were picked with part b -> withdrawn as a selection: builds are made for all 107 part-a pairs (the cohort part b tested);
  part b's per-pair number is shown only as information.
- P2 the +1.78 compares two overlapping cohorts with different champion weights -> two checks added after part b was seen (second
  look at part b, stated): within each champion (weighted by candidate holders) +1.85 [+0.54, +3.23]; existing side without any
  candidate holder +1.92 [+0.59, +3.34]. Same answer. Still team-fair residual gaps (association), not a raw win-rate gain.
- P2 make-builds: items a core card needs go in first; a build that breaks a rule is not written. 107 builds, 0 breaks.
- P3 per-pair rows keyed by champion + canonical ids (names for display only); unknown support ids dropped.

## Source 2: players with strong numbers, win or lose (owner 2026-12-08), declared before running
- The collected games with stats (mayhem-games-2026-12*.json; same ids as all2.json), EVEN ids, games of 10+ minutes, 3+ items.
- Strong = top 10% of the champion's rows by damage to champions per gold earned. Win is not used to pick them.
- find-strong.mjs (header): pairs held by 15+ strong players with lift >= 1.5 over the champion's other rows, then the same logic,
  kind and "new" rules as source 1; at most 2 per champion. Test: pairs.mjs MODE=test on part a, then the part-a kept ones on part b
  once, same gate as source 1 (candidate interval above 0 and difference above 0). Known risk (standout sets 1-7): strong numbers
  did not mean more wins before; the test decides.

## Source 2 result
- find-strong.mjs: 144,232 even-id games with stats (all collected files; more than all2's even half), 1,376,731 rows; 5,849 pairs
  with 15+ strong holders, 3,790 with lift >= 1.5, 2,042 linked, 1,536 new -> 253 candidates on 137 champions.
- Part a (once): candidate holders +5.80 [+4.43, +6.66] (6,136); existing +2.94 (101,466); difference +2.86 [+1.55, +3.80];
  within champion +2.99 [+1.69, +3.94]. 172 kept (point above 0).
- Part b (once): candidate holders +6.12 [+4.62, +7.30] (4,306); existing +3.19 (87,901); difference +2.94 [+1.51, +4.24];
  within champion +3.03 [+1.63, +4.37]; existing without candidate holders +3.04 [+1.57, +4.36] -> PASS.
- Reading: pairs chosen by who made strong numbers (wins not used directly; the published-build filter carries an all-id baseline, see Codex review 2) win about 3 points more than the current builds on games
  not used to find them, more than source 1 (pairs chosen by win, +1.8). The owner's idea holds here: strong numbers at the same
  gold point to card pairs that also win. (Unlike standout sets 1-7, which judged single cards/items against the tree, not pairs.)
  Same limits as source 1 (association; indirect leak through the published builds).

## Source 3: card pairs creators explained (2026-12-09), declared before running
- From knowledge/creator-claims (every statement read from the creator notes): claims of type "pair" with sign "+", a known
  champion, all cards known. Each 2-card subset of a claim is one pair. Taken WITHOUT looking at our measured verdicts
  (claims-test.mjs measured them on all ids; that is not used to choose here).
- Same "new" rule (not both cards in one published build of the champion); no link/kind screen (the creator gave the reason).
- Test: pairs.mjs MODE=test PART=a once; the part-a kept ones (point above 0) on part b once; gate as sources 1-2.

## Source 3 result
- 186 creator pair claims with known ids -> 276 pairs, 6 already in a published build -> 256 candidates (candidates-creator.json).
- Part a (once): candidate holders +4.64 [+2.79, +6.23] (2,558); existing +3.26 (64,432); difference +1.38 [-0.42, +3.06];
  within champion +0.98. 106 kept (point above 0).
- Part b (once): candidate holders +6.05 [+3.66, +7.88] (1,874); existing +3.43 (47,376); difference +2.62 [+0.34, +4.54];
  within champion +2.12 [-0.10, +4.21]; existing without candidate holders +2.72 [+0.41, +4.67] -> PASS (gate), within-champion
  interval touches 0.
- None of the 106 is in source 1 or source 2: creators add pairs our data search did not pick.
- Same limits as sources 1-2 (association; indirect leak through the published builds). Part a alone did not pass the difference
  interval, so this source is weaker than source 2.

## Codex review 2 (codex-review2.md, "Fix") and what was done
- P1 indirect leak through the published builds (T420 baseline saw all ids) applies to sources 2 and 3 too; wording "chosen ONLY"
  withdrawn. A clean holdout would need a published-build snapshot built without odd ids (not done).
- P2 source 3: the pass is a pooled cohort result under the declared gate; within champion +2.12 [-0.10, +4.21] touches 0.
- P3 source 2 implemented rules, for reproducibility: 200+ eligible rows per champion; ties at the top-10% cut excluded; the
  comparison frequency is smoothed; ranking by rounded lift. Source 3 count: 186 positive records with resolved ids, 6 of them with
  one resolved card; 180 give 276 pair occurrences, 262 unique pairs, 256 after the "new" filter. Source 3 part a met the gate
  (candidate interval above 0, difference point above 0); its difference interval crossed 0, which the gate allows.
- Creator claims test fixes: see the header of knowledge/creator-claims/claims-test.mjs.
## Stage 1 in the app: missing cards (owner 12-09 «ليش ماتطبقها على الشجرة وتسوي تحسينات»), declared before any app number
- add-missing.mjs: the part-a kept pairs of sources 1-3 (375 unique). Where one card is already in a published build, the other card
  is added to that build's cards (membership only; items, boots, core, name, why unchanged). A card whose addition breaks a T423 rule
  is skipped. New lines (48 pairs) wait for stage 2.
- App copy scratchpad clean-t431 = HEAD bcf3ba5; tree rebuilt with the T420 steps (apply-builds on the pre-T420 tree, T418
  add-direction-weights) from out/, merge-tree.mjs puts in only the changed champions.
- Both apps get LINE_STRENGTH refit --fit=even (T421 make-strength.mjs) for testing: base = HEAD tree, new = clean-t431 tree.
- Checks on part a first, then part b once:
  1. app-compare.mjs (item match of the shown line after 0/1/2/4 cards): PASS when the new - old interval's upper end is >= 0 after
     1 and 4 cards (no sure item loss; items are not changed, only which line is shown).
  2. validate-t422.mjs (shown line's on-line minus off-line win gap): PASS when new - base interval's upper end is >= 0 (T422 rule).
  3. Reported, no gate: "line holds a held card" share (app-compare).
- If both pass: refit --fit=all, tsc, tests, Codex review, preview for the owner; nothing moves into the repo without his word.

## Source 4: tanks and supports with strong numbers (owner 12-09 «ادرس التانكات والداعم»), declared before running
- find-strong.mjs with STAT (header): tank = (damage taken + self-mitigated) / gold on tank-role champions; cc = CC time / gold on
  tank or support roles; heal = total heal / gold on support (non-tank) roles. The data has no heal or shield on teammates, so support
  shields are not measured. Same even ids, same pair rules, at most 2 per champion per stat.
- Pairs already in the source 1-3 kept lists are dropped. Test as sources 1-3: pairs.mjs part a once, kept ones on part b once, same
  gate. Then compared with the creators' tank/support claims (creator-claims), written into الدروس-المستفادة.md.

## Stage 1 result (missing cards in the app)
- Changed champions in the tree: 121 (472 cards added to builds; 5 skipped by rules; opposite-kind memberships dropped by apply-builds).
- Part a: items +0.01 / -0.00 / +0.01 after 1/2/4 cards (no loss); line holds a held card 27.0->29.2, 44.6->47.8, 64.3->67.8%;
  win gap base +1.02, new +0.96, new - base -0.05 [-0.17, +0.06] PASS.
- Part b (once): items +0.00 / +0.00 / +0.01 [-0.00, +0.01] (no loss); line holds a held card 27.0->29.1, 44.7->47.7, 64.2->67.8%;
  win gap base +1.07 [+0.67, +1.54], new +1.09 [+0.68, +1.55], new - base +0.02 [-0.08, +0.12] PASS; shown line changed 4.1%.
- Reading: the shown line follows the player's cards about 3.5 points more often; item and win checks pass (intervals reach 0). Not a win gain.

## Source 4 result, part a
- 194 candidates (tank 71, cc 74, heal 63 found; 11 already in sources 1-3; overlaps merged). Part a: candidate holders +1.07
  [-0.48, +2.53] (3,414); existing +3.00; difference -1.93 [-3.46, -0.36] -> FAIL as a whole. Not taken to part b as a whole.
- Per stat on part a (holder-weighted, seen after the result): heal pairs +3.68 (732 holders), tank +1.83 (1,474), cc -0.95 (1,309);
  existing +3.00. Reading: absorbing damage or CC time at the same gold does not point to winning pairs; healing may.
- Declared now, after part a: the heal pairs alone (per-pair point above 0 on part a) are tested once on part b with the same gate.
  Chosen on part a only; part b not seen for source 4.
- Heal pairs on part b (once): 32 pairs, candidate holders +5.12 [+0.60, +9.14] (425); existing +2.90; difference +2.22 [-2.04,
  +6.25] -> PASS by the gate, but few holders and a wide interval: weak evidence. 20 of the 32 positive on part b.
- Creators on tanks and supports (claims-tested.jsonl, judged claims): tank champions hold/lean 342 of 799 (43%), reversed 56 (7%);
  support champions 254 of 669 (38%), reversed 78 (12%); others 849 of 2,085 (41%), reversed 210 (10%). Single-card praise of
  tank-type cards (gives health, resists, shield or heal in card-mechanics.json): 163 of 329 hold/lean (50%), reversed 12 (4%); other
  cards 647 of 1,775 (36%), reversed 187 (11%).

## Stage 2 in the app: new lines (owner 12-09 «واضف هده البلدات الجديدة»), declared before any app number
- add-lines.mjs (header): at most one new line per champion from the kept pairs of sources 1-4 with neither card in any published
  build; the owner's accepted pairs win their champion. 40 lines, named in names.json (short Arabic names). Then add-missing.mjs on
  top (now with source 4 heal pairs too), then the T423 audit (must be 0 breaks).
- App copy clean-t431 rebuilt from HEAD the same way; make-targets.mjs adds the new lines' core pairs; strength --fit=even both apps.
- Same checks and gates as stage 1 (base = HEAD, even fit), part a then part b once. Reported: share of players whose shown line is
  a new line.

## Stage 2, part a (first run) and a fix
- Part a: items -0.12 [-0.14, -0.10] / -0.11 / -0.12 / -0.12 [-0.13, -0.10] after 0/1/2/4 cards -> FAIL (item gate); win gap
  base +1.02, new +0.93, new - base -0.09 [-0.29, +0.11] (passes); line holds a held card 30.7 / 49.1 / 68.6% (base 27.0/44.6/64.3).
- Cause looked up: 8 champions change their 0-card line (3 to a new line). The line table splits a holder tied between lines
  equally, so a new line with items like an old one took half of the old line's holders and moved the priors.
- Fix (apply-builds-t431.mjs, header): a tie between an old line and a new line goes to the old lines; new lines get only players
  whose items match them strictly better. Re-run part a (tuning on part a), then part b once.
- Run 2 (tie fix), part a: 0-card line unchanged for every champion; items +0.00 / +0.00 / -0.08 / -0.10 [-0.11, -0.08] after
  0/1/2/4 cards -> still FAIL (item gate after 4); win gap new - base -0.02 [-0.21, +0.18]; 19 new lines get no line-table holder.
- Next try on part a: CORE_ONLY=1 (add-lines.mjs header): new lines hold only their two core cards, so a player's generic cards no
  longer pull him to a new line.
- Run 3 (CORE_ONLY=1), part a: items +0.00 / -0.00 / -0.08 / -0.09 [-0.10, -0.08]: FAIL. Look-up (who-loses): switches to another
  old line +0.26 per player (21,096); switches to a new line -8.60 (5,419), of them 4,506 hold none of the new line's cards (-9.77).
  Cause: LINE_STRENGTH base strength of the new lines (strongest-line rule), not the membership.
- Fix (strength-newlines.mjs, header): a new line is reached only through its own cards (base = the champion's lowest old base; only
  member cards keep terms on it). Run 4: full cards (CORE_ONLY=0) with this fix, part a.
- Run 4 (strength fix), part a: items +0.01 / -0.05 / -0.09 [-0.10, -0.08]: FAIL; win gap -0.10 [-0.30, +0.07]. Look-up: still
  4,986 players shown a new line holding none of its cards (-7.3). Not strength: the line table gives a new line the holders whose
  items match it one item better, and their common cards then point other players to it (heldLine).
- Run 5 on part a: NEW_NO_LT=1 (apply-builds-t431.mjs header): new lines take no line-table holders; with the strength fix.
- Run 5 (NEW_NO_LT), part a: items +0.01 / -0.04 / -0.07 [-0.08, -0.05]: FAIL; win gap -0.11 [-0.30, +0.06]. Look-up (dbg1): the
  strongest-line rule picked new lines because their non-member terms (negative ones too) were dropped, so they had no negative terms.
- Run 6 on part a: NEW_BASE=floor (strength-newlines.mjs header) with NEW_NO_LT=1: new lines are not shown by the strength rule; they
  can still be shown through membership (see review 3 answers).
- Run 6, part a: items +0.02 / -0.01 / +0.01 [0.00, 0.02] after 1/2/4 cards (PASS); line holds a held card 29.1 / 47.8 / 67.9%;
  win gap base +1.02, new +0.86, new - base -0.16 [-0.34, +0.01] -> PASS by the rule (upper end at 0, close). Run 6 is the candidate;
  part b once with it.

## Stage 2 result, part b (once, run 6 candidate)
- Items +0.02 [+0.01, +0.03] / -0.00 / +0.01 [-0.00, +0.02] after 1/2/4 cards (PASS); line holds a held card 27.0->29.0,
  44.7->47.8, 64.2->67.9%. Win gap base +1.07 [+0.67, +1.54], new +1.05 [+0.62, +1.47], new - base -0.03 [-0.20, +0.12] PASS;
  shown line changed 4.9%.
- What the candidate does: 547 cards added to builds (the line follows the player's cards more), 40 new lines on the tree page and in
  card advice; the strength rule never picks a new line (NEW_NO_LT, NEW_BASE=floor). Part b, even fit, players with 4+ cards:
  a new line is the shown line for 0.00 / 0.75 / 1.41 / 2.13% after 0/1/2/4 cards and the alternate for 3.4-3.7% (selection
  counts, not screen views; membership fallback is one confirmed route). Not a measured win gain.

## Codex review 3 (codex-review3.md, Verdict: Fix) and answers
- P2 new lines still shown: correct; "never shown" above is withdrawn. Measured on part b (new-shown.mjs in scratchpad): a new line is
  the shown line for 0.00 / 0.75 / 1.41 / 2.13% of players after 0/1/2/4 cards (through heldLine membership when the held card has no
  line-table row) and the alternate line for 3.4-3.7%. This is the behaviour both parts measured; kept, wording fixed.
- P2 old lines' strength moves: correct. make-strength splits item ties with the new lines, so old bases change for 36 of 40 champions,
  and the extra zero column widens heldLine smoothing. Kept: it is inside the measured candidate (both parts pass); stated here.
- P2 part-b boundary: the owner was shown part-b numbers for each build (e.g. Graves "part b +25"), so his judgements are not
  independent of part b. They decide 2 new lines (Xerath, Annie). Stated; the other 38 lines are ranked on part a only.
- P3 owner parser reads one judgement per row (Graves/Lillia row): no output change (Lillia's pair is already in published builds).
  add-missing reads memberships after new lines and earlier additions (41 of 547 additions sit on new lines); each passes T423 rules.
- P3 target hints stop after three pairs in line order, so 13 new lines (4th/5th) are not in the zero-card hints. Left as is.
- P3 wording: lessons 14-16 rewritten (part-a estimates for tank/cc, heal interval crosses 0, lesson 16 = single-card praise, hold+lean).

## Owner point 12-09: R builds need Axiom Arc or Malignance (parked by the owner: «نناقشها لاحقا»)
- Odd ids, R-card holders with vs without either item, within champion: +0.2 [-0.4, +0.8]; Final Form +2.6 [+0.4, +4.9]; others
  cross 0. 4 of the 40 new lines hold an R card (Neeko, Kai'Sa, Vayne, Zaahen), none with the items. No change made.

## Plan point: reversed creator claims vs the tree (declared before the app run, 12-09)
- reversed-tree.mjs (scratchpad): of the "+" claims judged reversed, the published tree uses 5 cards and 33 items (38 champion pairs).
- Items were re-checked inside the line (reversed-items-line.mjs: players sharing >= 2 of the line's other items, holders vs not).
  Kept when even ids' 95% interval is below 0 and odd ids' too: Caitlyn Rapid Firecannon (-1.9 / -4.2), Ezreal Blade of The Ruined
  King (-3.0 / -5.7), Heimerdinger Zhonya's Hourglass (-5.5 / -5.7), Udyr Rylai's Crystal Scepter (-4.7 / -5.4), Nami Imperial Mandate
  (-4.8 / -3.8). Each is swapped (swap-reversed.mjs) for the most bought other item of the line's non-holders on even ids.
  Leaks: the claims' verdicts used all ids; odd ids confirm. Holders of a defensive item may be players already losing.
- App test: run-6 candidate (fit even) vs candidate + swaps, part a then part b, same gates as stage 2.
- Result, part a (candidate vs candidate + 5 swaps): items -0.01 / -0.02 / -0.02 / -0.02 [-0.03, -0.02] after 0/1/2/4 cards -> FAIL
  (item gate); win gap +0.04 [-0.04, +0.12]; shown line changed 0.7%. Swaps not shipped; part b not run.

## Codex review 4 (codex-review4.md, Fix) and release
- P1: release files built again without swaps (SWAP=0), lineStrength refit --fit=all then strength-newlines.mjs; T423 audit 456
  builds, 0 rule breaks; tree and target files byte-equal to the run-6 copy; tsc 0; tests 1618 pass. P2/P3: wording fixed above
  and in lessons 14 and 16. Owner said «انشر» on 2026-12-09.
