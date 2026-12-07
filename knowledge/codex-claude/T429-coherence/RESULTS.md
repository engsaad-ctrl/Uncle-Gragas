# T429: coherence of the published builds (owner 2026-12-07 «تناسق الحالية وبعدها بلدات جديدة»)

Audit (audit.mjs, read only) of the 416 published builds (T423 out = v0.1.219..221), general rules only:
- game rules (T423): 0.
- mage (Riot first role "mage", has mana) AP build whose first item has no mana (owner rule «كل ساحر يبدأ بغرض مانا»): 51 builds;
  49 already hold a mana item later in the list (order only), 2 hold none.
- Heartsteel not first (owner rule: stacking items first): 16 builds (order only).
- same item set as another build of the champion: 63 pairs (T422 candidate addresses this: items from each build's own card holders;
  item gain sure, win -0.16 not sure; waits for the owner).
- core card grows with a stat no item gives: 8 builds (small; held cards are handled in the app by T427).
- Not acted on, data too weak: attack items on "non-attackers" (28), Heartsteel on "non-frontline" (15), card damage side (4): the kit
  tags behind them mislabel many champions (melee bruisers without "frontline", heal cards tagged ap) - false alarms seen by hand.

## Order fixes (owner «اكمل العمل», 2026-12-07)
- order-fix.mjs (order only): Heartsteel later -> first (16); else a mage AP build with a mana item later -> it goes first (47).
  63 builds; audit after: stackFirst 0, mageManaFirst 4 (Azir x2 hold no mana item; Swain, Sylas: Heartsteel first wins over the
  mage rule). App copy scratchpad clean-t429 (54541d8 + the reordered tree): tsc OK, vitest 1606 pass.
- Codex review (codex-review.md) "Fix": P2 the order is the app's priority: adaptItems swaps from the tail and T427 keeps the first
  item, so the adapted items change for these 63 lines (not only the shown order) - my "order only, tests cannot move" was wrong.
  P2 the stacking rule covers Heartsteel only (Rod of Ages stays late). P3 route tag ties, P3 reserialized unchanged builds.
- Declared before running: the app replay test (T427 test-3.mjs, unchanged): old = 54541d8 emit, new = this tree's emit; part a,
  then part b (part b seen many times before: a stated limit). Gate as T427: new - old win, lower bound not below -1.

- Result (replay-a.json, part a): 9,939 of 266,691 eligible players get other adapted items (non-holders checked 3,778 of 20,000
  changed); items -1.34 [-1.62, -1.06]; win old +6.49, new +5.36, new - old -1.13 [-2.54, +0.41] -> FAIL (lower bound below -1).
  Part b not run (failed on a). Not moved, not released. Cause: the tree order is also the adapt priority (tail swapped first, first
  kept), so moving a mana item / Heartsteel first makes the adapt drop damage items instead.
- Possible next (owner's word): keep the tree order as the adapt priority and apply the owner's buy order only to the shown list after
  adapting (suggested item sets stay the same by construction).

## Display-only buy order (owner «نعم، طبّقه», 2026-12-07)
- src/app/buyOrder.ts: after adapting, the SHOWN list moves one item to the first non-boot place: the stacking item highest in
  STACKING's priority (Heartsteel, Hubris, Rod of Ages, Yun Tal, Tear items under any name); else for a mana mage (Riot first role
  mage, tree nm unset) on an AP-leaning line, its first mana item. Boots keep their places; the item set never changes; the tree data
  is unchanged, so the adapted items and the replay are unchanged by construction. Used in overlay.ts (build row, alt row, card-offer
  summary), championView.ts and treeView.ts. 146 published lines show a new order (display-moves.txt).
- Codex reviews 2-4: Fix, Fix, Ship (summary line, boots in place, the general stacking rule, Rod before Tear, Diadem, tests).
- App copy scratchpad clean-t429: tsc OK, vitest 1614 pass. Moved into the repo (5 files, uncommitted); publish waits «انشر».

Next (on the owner's word): order fixes (mana item first for mages, stacking item first) touch order only, so item-set tests cannot
move; then the twins via T422.
