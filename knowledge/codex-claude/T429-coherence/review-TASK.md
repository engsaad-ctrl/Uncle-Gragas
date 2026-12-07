# Codex review: T429 order fixes (read only)

The owner's rules: «كل ساحر يبدأ بغرض مانا سحري» (a mage starts with a mana item) and «Heartsteel والأغراض التي تكبر بالتراكمات تُشترى أولاً»
(Heartsteel and stacking items are bought first). knowledge/codex-claude/T429-coherence/order-fix.mjs reorders the published builds
(knowledge/codex-claude/T423-paper-fixes/out -> T429-coherence/out) and the tree lines in src/ai/augmentTreesData.ts (AUGMENT_TREES
lines[i][2] = [boots, ...items]). Order only: no item added or removed. The log is T429-coherence/order-fix.txt (63 builds), audits are
audit-before.txt / audit-after.txt (audit.mjs).

This worktree = HEAD 54541d8 + the reordered src/ai/augmentTreesData.ts (git diff shows one line). tsc clean, vitest 1606 pass.

Please check:
1. Does order-fix.mjs do only what it says (order only; boots first; unchanged builds/lines byte-equal; tree other data equal)?
2. Does the order of items inside a tree line change any app behaviour besides the shown buy order? Look at every reader of
   lines[i][2] in src/ (e.g. src/app/augmentTree.ts, item adapt / T427 card-stat items, line strength, line table, direction weights,
   the overlay/renderer). In particular: does adapt replace items from the END of the line (so moving an item to the front changes what
   gets swapped)? Is the first item treated specially anywhere (e.g. "first item" shown, boots detection by index)?
3. Two builds keep Heartsteel first although the champion is a mage (Swain "طاغية صامد", Sylas "متمرد صلب": Rod of Ages stays 3rd/4th).
   Is "Heartsteel first wins" a defect in the rule order, or fine?
4. Any build in order-fix.txt where the new first item is clearly wrong by the game (e.g. an item that needs another first)?

Answer with findings P1/P2/P3 (file:line, a concrete failure), then a one-word verdict: Ship or Fix.
