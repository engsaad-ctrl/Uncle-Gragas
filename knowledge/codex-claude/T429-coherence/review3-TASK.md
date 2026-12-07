# Codex re-review 3: T429 buy order on the shown items (read only)

Your review 2 (codex-review-2.md) said Fix. Changes since:
- P2 overlay.ts card-offer summary now prints buyOrder(line.items) too.
- P2 stacking: buyOrder now moves the stacking item first (STACKING list in src/app/buyOrder.ts: Heartsteel, Rod of Ages, Tear items,
  Yun Tal, Mejai's/Dark Seal by game text, plus Hubris the owner named first; Heartsteel leads when several, else the first in the line).
  The mage mana rule applies only when the line holds no stacking item.
- P3 boots: only the non-boot places are reordered; boots keep every place.
- P3 tests: full boots regex, every boot place checked, both rules asserted on every published line, Karma's support line checked.
All published lines reordered: display-moves.txt (119 lines). tsc clean, vitest 1613 pass. The tree data is unchanged.

Please check the new code and tests (git status / git diff in this worktree), the STACKING list against the game text (is any listed
item not a permanent stacker, or a clear one missing among items in the published lines?), and whether any line in display-moves.txt
now opens with an item that is clearly wrong to buy first. Findings P1/P2/P3 (file:line, a concrete failure), then Ship or Fix.
