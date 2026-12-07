# Codex re-review 4: T429 buy order on the shown items (read only)

Your review 3 (codex-review-3.md) said Fix. Changes since:
- P2 Tear line: Whispering Circlet / Diadem of Songs added to STACKING.
- P2 Rod vs Tear: STACKING is now a priority list (Heartsteel, Hubris, Rod of Ages, Yun Tal, then the Tear items under any name);
  the highest-priority stacking item in the line goes first (stackingFirst). Anivia / Cassiopeia now open with Rod of Ages.
- P3 Glory items removed (they lose stacks on death).
- P3 tests: the expected opener is computed from the INPUT line by priority; Karma's line must exist; a Rod-vs-Tear and a Diadem test.
- Not changed, by choice: overlay.ts:849 (the card-offer summary) shows the tree's own line, not the adapted one; that raw-vs-adapted
  difference existed before T429 (it showed the raw line's items before too) and is outside this change. It now shows that raw line in
  the owner's buy order. Say if you still see a defect T429 adds there.
display-moves.txt: 146 published lines change order. tsc clean, vitest 1614 pass. The tree data is unchanged.

Please check the code and tests (git diff / git status) and display-moves.txt for a clearly wrong opener. Findings P1/P2/P3
(file:line, a concrete failure), then Ship or Fix.
