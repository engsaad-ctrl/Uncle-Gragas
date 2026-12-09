Review T431 (read only). Folder: knowledge/codex-claude/T431-strong-builds. Read RESULTS.md first (the declared method and results),
then pairs.mjs and make-builds.mjs. Helpers they import: ../T423-paper-fixes/rules.mjs, ../T422-build-items/test-items.mjs (same
team-fair grouping and bootstrap).

Goal: find new card pairs per champion whose holders win more (team-fair residual) than holders of the champion's published builds,
found on even game ids, tested on odd ids (part a to keep, part b once). Then full builds (items, boots, support cards) from even-id
holders.

Look for:
1. Leakage between find (even) and test (odd parts a/b); anything in part b used for choosing.
2. Bias in the comparison "pair holders vs existing-build holders" (selection, double counting, players in both groups, group means).
3. Bugs: twin card ids, canonical ids, pair keys, bootstrap (whole games, residual recomputed per replicate), the 2-per-champion pick.
4. make-builds.mjs: rule breaks, item/kind logic, support cards.
5. Whether the claim in RESULTS.md "Result 1" is stated honestly.

Answer in English, short: findings with P1/P2/P3 and file:line, then one word verdict: Ship / Fix.
