**P1/P2/P3 findings:** None. All 146 moves in `display-moves.txt` match the current code across 416 published lines. I found no clearly wrong opener under the stated priorities. Both Anivia and both Cassiopeia lines put Rod of Ages first after boots, and Karma’s support line opens with Diadem of Songs.

The card-offer summary at `src/renderer/overlay.ts:849` applies buy order to the raw line it already displayed. I found no new defect there under that contract.

I checked `git status` and `git diff HEAD`, reviewed the new helper and tests, and confirmed the tree data is unchanged. TypeScript passed. I did not rerun the full Vitest suite.

**Ship.**