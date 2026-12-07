# T427: items follow the stat a held card grows with (logic, no win data)

Owner 2026-12-06, after his Miss Fortune game (Don't Blink, Giant Slayer; he built Youmuu's and Boots of Swiftness, the app had neither):
«اقتراحات البرنامج لهذا النوع من البلدات صحيح بعيدا عن المباريات», «ليس فقط السرعه اي استات بالاعتماد على المنطق».

Prototype: stat-items.mjs (not in the app). It runs after adaptItems on the shown line.
1. cardDemand: what each card grows with and by how much (w = extra gold per gold of the stat), from the card numbers (conversion
   source: ratio x gold of the result / gold of the source; percent multiplier: factor - 1) and the text "X% damage per N <stat>"
   (1% damage = 100 gold, assumption). Abilities that crit: crit w 1; crit-scaling cards: w 0.5 (assumptions). Cards that work only
   away from fights (fountain, out of combat, off after taking damage) and quest rewards give nothing.
2. statItems: a stat no non-boot line item gives is open; the weakest non-boot item after the first may become a same-kind pool item that
   gives it, when its worth with the cards beats the old item's by 100 gold and it still suits the line alone (85% of the old item's
   line worth). At most 2 swaps. Boots: best worth within the same boots kind. A card never turns the damage kind.

Preview (preview.mjs on the owner's 13 logged games; breadth.mjs over every champion x card in his tree):
- Miss Fortune (The Boom and the Bass, Soul Siphon, Don't Blink, Giant Slayer): Serylda's Grudge -> Youmuu's Ghostblade. Boots stay
  Berserker's Greaves (attack-speed boots keep their kind).
- Breadth: 676 of 3,687 champion x card lines change (18.3%). Examples (examples.mjs): Galio + Tap Dancer: Thornmail -> Dead Man's Plate;
  Annie + Purist - Caster: Liandry's -> Nashor's Tooth; Olaf + Fortified: Mercury's -> Plated Steelcaps; Wukong + Jeweled Gauntlet:
  Trinity Force -> Infinity Edge.
Next (after the owner's «اعتمد»): a declared no-loss check on held-out games, Codex review, then the move into src/app/augmentTree.ts.

## No-loss check, declared before any run (2026-12-07, owner «اعتمد» on the preview)
The rule is chosen by logic (owner); games only check it does not lose. Nothing in the rule was fitted on games.
- Players (test.mjs): all2.json odd ids, a champion with a tree, 3+ finished non-boot items, holding 1+ card with a stat (cardDemand).
  Old = the app today: buildLine(his cards) then adaptItems (no enemy given, winItems/winBoots as the app). New = statItems(old, his cards).
- 1. win: team-fair residual win (T422 test-items.mjs grouping: champion x item count x enemy frontline x team-strength cut, priors
  from even ids) of players who finished 3+ of the 5 non-boot items, new set minus old set. Only players whose items change count.
- 2. items (reported, no gate): share of his finished items in the new 5 minus the old 5.
- 400 game resamples (whole games of all rows, residuals recomputed), seed 12345. Part a for the code; part b once.
- PASS (same as T422): on part b, new minus old on-build win not lower than -1 point.

## Results (2026-12-07; first run of part a crashed for memory: the League client held 13 GB, owner restarted it)
- Part a (report-a.json): 24,599 of 457,713 players get other items; items -6.37 [-6.53, -6.22]; on-build win old +3.18, new +3.29,
  new - old +0.11 [-0.45, +0.67].
- Part b once (report-b.json): 24,061 of 454,718; items -6.47 [-6.64, -6.31]; win old +2.64, new +3.24, new - old +0.61 [-0.04, +1.19]
  -> PASS.
- Reading: players holding these cards buy the new items less often than the old ones (the rule is logic, not a copy of what they
  buy), and those who do build the new items win no less, likely a little more. Observational. Next: Codex review.

## Codex review 1 (codex-review.md) and the fixes, declared before re-running
- P1 locked items: the app locks a card's own item, enemy counters and every item an earlier step brought in; the first non-boot item
  never leaves (was index 0, a boots-first line exposed its first item). test.mjs locks the same.
- P1 conversions that remove their source (ADAPt, escAPADe, Purist - Caster): the pull is signed, the stat's own multipliers (0 = removed)
  and the conversion's output after its multipliers: ADAPt AD 1.04 -> 0.19, escAPADe AP 0.97 -> 0.11, Purist AS -> none, No Mana No
  Problem mana 0.55 -> 0.79.
- P2: abilities-crit pull scales with the op's extra (Bracelet 0.33); crit over time half; the crit list only when the numbers carry no
  crit pull (Crit 'n Cast 0.77 -> 0.27); an effect with a condition word in its text counts half (Kill Secured 0.6 -> 0.3); crit counts
  only up to 100%; an item that is the line's only source of a stat leaves only for an item that also gives it (keeps burn, anti-heal,
  magic resist, heal power ...). Not fixed: effects with no number (Heavy Hitter, Armored Impact, Double Tap), item passives with no
  tag (Rylai's slow), unique-group aliases (the app's uniqueOnly runs after).
- P3: each swap is the best over every open stat and free slot, open stats found again after it; twin records with the most ops win.
- Test: the gate counts changed non-boot sets only (boots-only changes counted apart). Wording: the win contrast is an association among
  players who bought the items, not proof.
- Re-run: part a, then part b (a second look at part b: a stated limit). Same PASS rule. Breadth after the fixes: 657 of 3,454 (19.0%).
- Results 2: part a (report-a-2.json): 253,368 eligible, 12,402 get other main items (4,899 boots only); items -9.11; win new - old
  +0.25 [-0.80, +1.09]. Part b (report-b-2.json): 251,504 eligible, 12,066 changed (4,770 boots only); items -9.20; win old +3.04,
  new +4.10, new - old +1.06 [+0.15, +2.06] -> PASS. An association among players who bought the items, not proof.

## Codex review 2 (codex-review-2.md) and the fixes, declared before re-running (2026-12-07)
- P1 locks: an enemy counter the enemy calls for stays even when it was already in the line; the boots stay when winBoots weighed them
  against this enemy (its champion has boots data and the enemy is known).
- P2 unique groups: one shared check (src/app/statItems.ts canon/uniqueGroup/clash): an item that only exists as another item's later
  form (the game file's specialRecipe: Muramana, Seraph's Embrace, Fimbulwinter) is the item bought; quest-aware as uniqueOnly. Used by
  winItems, the card items, uniqueOnly and the stat pass. The stat pass now runs on the cleaned line (after uniqueOnly) with the surviving
  locks.
- P2 card reading: "missing health" and "over/than the target" are conditions (Ominous Pact MS 0.36 -> 0.18, Don't Blink 0.83 -> 0.42); a
  card with state ops is read by its states (Mad Scientist: each state counts 1/2: HP 0.1, MS 0.2) instead of being dropped for "respawn";
  only a priced conversion from crit stands in for the crit list (Upgrade Infinity Edge gets crit 0.5 back); crit a held card gives
  counts toward the 100% cap (CARD_CRIT); LINE_KEEP and worth score against the rest of the line without the outgoing item.
- P3: boots are ranked only among boots that give a wanted stat; twin numbers and notes chosen by op count, then the lowest id.
- Not fixed (documented limits): flat vs percent MS and lifesteal vs omnivamp share one tag; no role/passive constraint beyond the
  only-source rule; Big Shot's AS -> crit damage unpriced; Purist - Caster AS loss stays (no pull, acceptable to Codex).
- Test 3 (test-3.mjs) replays the app itself: two builds of src (d146f4d as shipped = old; this patch = new), the overlay's call per player:
  buildLine(his cards in pick order), neededItems, adaptItems with enemyCounts from the game's enemy team and { champion, held }.
  Compared: sorted canonical non-boot sets; boots-only changes counted apart. Eligible = holds a card with a CARD_STAT row. Split,
  grouping, resamples, seed and PASS rule as before. Part a, then part b (a third look at part b: a stated limit).- Results 3 (test-3.mjs, the app replayed, enemy known): part a (report-a-3.json): 266,691 eligible, 11,385 get other main items (41
  boots only); items -8.78; win old +4.40, new +5.09, new - old +0.68 [-0.45, +1.89]. Part b (report-b-3.json): 264,718 eligible, 11,148
  changed (28 boots only); items -8.96; win old +2.78, new +3.64, new - old +0.85 [-0.49, +2.12] -> PASS (gate: not lower than -1).
  Players with no stat card whose main items changed (the shared unique check): 38 and 53 of 20,000 checked. An association among players
  who bought the items, not proof; a third look at part b.
## Codex review 3 (codex-review-3.md) and the fixes, declared before re-running (2026-12-07)
- P1 counters: the enemy counters are chosen first, in the list's order (anti-heal, armor, magic); a later counter that clashes with an
  earlier one is dropped, explicitly (crit physical vs healers + tanks: Mortal Reminder, not Lord Dominik's); a counter that clashes with
  a card's own item in the line is dropped. A card item, a soft item and the stat pass never take a counter's slot (inserted or already
  there); a counter goes into the place of an item of its own unique group, else the last free slot.
- P2 unique groups: one predicate, clash(a, b, quest) (same canonical item, or one group); a quest lifts the limit only between its own
  items (Stridebreaker still clashes with the Ultra Hydra Hydras). Card items are protected by canonical name. winItems gets the quest
  set. uniqueOnly uses clash: a later clashing item becomes a filler (his kind first, then any kind) that clashes with nothing; a card's
  own item or a counter stays over the other one; with no filler the extra item leaves the line. Boots in the stat pass check clash too.
- P2 soft items: the kept soft pick follows the candidate order again (was build order: a non-holder change).
- P2 card reading: conversions into crit (Jeweled Gauntlet and its twin: AP into crit) leave CARD_STAT: CARD_CRIT_FROM; their crit counts
  toward the 100% cap with the build's own AP, and they pull their source only while the build's crit is under 100%. A conversion in one of
  a card's states counts its share; the crit-list fallback stands down only for a positive priced crit contribution.
- P3: twin records and notes get a last stable tie-break; test-3 counts boots-only by the boots' names and records each emit's file hashes;
  it writes the first 60 non-holder changes (report-*-3b-nonholders.json) to classify their causes.
- Not fixed, documented: the replay gives requirements in pick order, the overlay in its champion-rated list order (not reproducible
  offline); the condition half applies to a card's whole pull; the app has no state input (Mad Scientist uses the state average); purchased
  vs capped mana share a tag; no passive constraints beyond the only-source rule.
- Re-run (test-3.mjs, both builds emitted again): part a, then part b (a fourth look at part b: a stated limit). Same gate.- Results 3b (report-a-3b.json, report-b-3b.json): part a 25,903 changed, win new - old +0.17 [-0.72, +1.18]; part b 25,537 changed,
  -0.06 [-1.08, +0.92] (PASS by the gate, but the gain is gone). Players with no stat card whose main items changed: 911 and 855 of
  20,000 (was 38 and 53): the counter reservation, the counter priority and the new cleanup changed the lines of every player, not
  only of card holders (examples: report-*-3b-nonholders.json: Thornmail, Chempunk Chainsword, Mortal Reminder brought in or moved).

## Decision after Results 3b (2026-12-07): the counter and cleanup defects are a separate task
- Codex review 3's three repros (a soft item over a counter already in the line; Mortal Reminder taking Lord Dominik's place; the same
  item twice left in the line) give the same result on the shipped build d146f4d (repro.mjs on its emit): they are defects of the
  shipped adaptItems, not made by T427. Fixing them moves 4% of all players' lines, which needs its own declared test (new task).
- T427 keeps the round-2 adaptItems (alias-aware presence, counter and boots locks for the stat pass, the stat pass after cleanup), with
  the soft pick in the card's order again (Codex review 3). The stat pass keeps the round-3 changes that act inside it only: clash with
  the quest lifting only its own items, clash on boots, crit from conversions (CARD_CRIT_FROM), stable tie-breaks.
- Re-run (test-3.mjs): part a, then part b (a fifth look at part b, stated). Same gate.- Results 3c (report-a-3c.json, report-b-3c.json): part a 10,460 changed (41 boots only), items -9.74, win old +4.21, new +4.79, new - old
  +0.58 [-0.52, +1.80]; part b 10,159 changed (27 boots only), items -9.92, win old +2.54, new +3.27, new - old +0.73 [-0.75, +2.22] ->
  PASS. Players with no stat card whose main items changed: 0 and 1 of 20,000. An association among players who bought the items, not
  proof; a fifth look at part b.
## Codex review 4 (codex-review-4.md) and the fixes, declared before re-running (2026-12-07)
- P1: in the cleanup, when the second item of a clash is a card's own item or an active enemy counter and the first is neither, the
  first becomes the filler (Seraph's Embrace + Maw of Malmortius vs 3 magic: Maw stays).
- P2: a card's item is protected by its canonical name in every slot search (Seraph's Embrace holding an Archangel's Staff need stays).
- P2 crit: an item's crit comes from the app's ITEM_CRIT table (Yun Tal 25%); stat tags now cover every finished shop item and boots
  (134 items, counters and fillers included), so the cap sees the whole build. A conversion into crit is valued for the part of its
  source whose crit still fits under 100%, and its source joins the wanted stats while the build is under 100%.
- P3: a state-scoped replacing conversion removes its source for that state's share only; a zero crit op does not stop the crit-list
  fallback. test-3 gives the overlay's card id (augments.json id) for the game's twin id and hashes every emitted file it can load.
- Re-run (test-3.mjs, new build emitted again): part a, then part b (a sixth look at part b, stated). Same gate.- Results 3d (report-a-3d.json, report-b-3d.json; emit hashes inside): part a 11,319 changed (41 boots only), items -10.07, win old
  +4.23, new +4.96, new - old +0.73 [-0.33, +1.99]; part b 10,972 changed (27 boots only), items -10.36, win old +3.19, new +3.73,
  new - old +0.54 [-0.92, +1.90] -> PASS. No-stat-card players changed: 4 and 2 of 20,000. Association, not proof; sixth look at part b.
## Codex review 5 (codex-review-5.md) and the decision, declared before re-running (2026-12-07, owner «انشر» while it ran)
- Its P1/P2 inputs (a hard Archangel's Staff need with Seraph's Embrace, Maw, Winter's Approach ...) all come from the alias-aware
  cleanup added in rounds 2-4, not from the stat pass. Decision: adaptItems goes back to d146f4d exactly, plus three things only: the
  counters set (no behavior change), the boots lock, and the stat pass after uniqueOnly. With no stat card the line is the shipped line.
  The alias gaps of the shipped winItems/uniqueOnly join the three repro.mjs defects in the separate task.
- The stat pass keeps its own canonical clash (it never brings in an item that clashes with the line under any name), the crit table,
  the tags for all shop items and the conversion headroom. Card generation: a replacing conversion counted once per state; a crit op
  stops the fallback only with a finite positive extra (no emitted card changes: same cardStatData.ts).
- Not fixed, documented: a conversion source (AP for Jeweled Gauntlet) cannot open a slot by itself; the replay's requirement order.
- Re-run (test-3.mjs): part a, then part b (a seventh look at part b, stated). Same gate.- Results 3e (report-a-3e.json, report-b-3e.json): part a 11,221 changed (41 boots only), items -10.12, win old +4.32, new +5.05, new -
  old +0.73 [-0.37, +2.00]; part b 10,861 changed (27 boots only), items -10.39, win old +3.19, new +3.76, new - old +0.57 [-0.87, +1.88]
  -> PASS. No-stat-card players changed: 0 and 0 of 20,000. Association, not proof; seventh look at part b.- Note on Results 3e (Codex review 6): "changed" counts core changes; boots-only changes are apart (a: 11,221 + 41; b: 10,861 + 27).

## Codex review 6 (codex-review-6.md) and the fixes, declared before re-running (2026-12-07)
- No findings on item retention or on lines without a stat card (identical to d146f4d).
- P2: an open stat must come in usable (crit over 100% does not count), so no swap is made for crit the build cannot use.
- P2: all card conversions into crit share the room: an item's conversion crit is capped once, jointly, and valued for the part that fits.
- P3: a line with two boots keeps its boots. test-3 counts a non-holder as changed when the ordered item list differs.
- Re-run (test-3.mjs): part a, then part b (an eighth look at part b, stated). Same gate.- Results 3f (report-a-3f.json, report-b-3f.json): part a 11,220 core changes + 41 boots only, win new - old +0.73 [-0.37, +2.00]; part b
  10,861 + 27, +0.57 [-0.87, +1.88] -> PASS. No-stat-card players with any change in the ordered list: 0 and 0 of 20,000.
- Codex review 7: Ship. Moved into the app and released on the owner's «انشر» (2026-12-07).
- Separate task (not in this release): the shipped adaptItems defects (repro.mjs: a soft item over a counter, counter priority, the same
  item twice) and the alias gaps of winItems/uniqueOnly (Muramana, Seraph's Embrace, Fimbulwinter); fixing them moved 4% of all lines.