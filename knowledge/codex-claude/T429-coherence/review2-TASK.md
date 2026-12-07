# Codex review 2: T429 buy order on the shown items only (read only)

Your first review (codex-review.md) showed that reordering the tree lines changes the adapted items; the app replay then failed
(RESULTS.md). The owner approved the alternative: keep the tree as it is and apply his buy order only to the SHOWN list after adapting.

This worktree = HEAD 54541d8 + (git status): new src/app/buyOrder.ts, tests/app/buyOrder.test.ts, and calls in
src/renderer/overlay.ts, src/renderer/championView.ts, src/renderer/treeView.ts. src/ai/augmentTreesData.ts is unchanged.
tsc clean, vitest 1610 pass. Over all published lines, 64 change order: the 63 of order-fix.txt plus Karma's heal line
(Diadem of Songs before Moonstone Renewer; the owner named Karma among the mages).

Please check:
1. buyOrder changes only the order (never the item set, boots stay where they are) and matches the owner's two rules as written in
   the file header. MANA_MAGES: Riot first role "mage", tree nm unset, ids < 10000 - is the list right for the current data?
2. Every place the adapted tree items are SHOWN to the player now uses buyOrder, and no place that DECIDES items (adaptItems, statItems,
   item sets sent to the client, lines.ts, the replay harness) reads the reordered list. Anything missed (e.g. a client item-set export
   of the tree line, a copy/share text, swap notes that name places)?
3. Any UI code that relies on the shown list index (e.g. "swapped" marks, the first item highlighted, owned-items pins)?
4. Anything wrong in the tests.

Answer with findings P1/P2/P3 (file:line, a concrete failure), then a one-word verdict: Ship or Fix.
