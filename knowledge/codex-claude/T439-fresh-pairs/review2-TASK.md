# Codex task T439 review 2: the tree change before it goes to the owner

Read-only. Do not modify files.

Read RESULTS.md (this folder), sections "Stage 1 in the app" and "Stage 1 results". The change: add-missing-t439.mjs adds the second
card of each strong pair to the published builds (../T431-strong-builds/out -> out/), then patch-membership.mjs writes only the
line membership of those cards into src/ai/augmentTreesData.ts (tree.a[cardId][2]); nothing else in the tree changes.
The list of additions: added-cards-t439.txt (champion | build | + card (with partner; source)).
Card texts: ../../tree-improve-2026-12-05/card-texts.json; kits: ../../tree-trial/kit-sheets/<id>.md; rules: ../T423-paper-fixes/rules.mjs.
How the app reads membership: src/app/augmentTree.ts (fitOffer, heldLine, buildLine).

Questions:
1. Is patch-membership.mjs correct and complete (same rule as apply-builds, nothing else changed, twin ids, kind rule)? file:line.
2. Go through added-cards-t439.txt: list additions that break game logic for that champion or build (a ranged-only card on a melee
   champion, a card for a damage kind the build does not deal, an Upgrade card whose item the build lacks, a card that cannot work
   with the champion's kit). Give champion, build, card, reason. Do not judge by win numbers.
3. Anything in the stated results that is overstated?
Findings as P1/P2/P3, then the logic-break list as a fenced json block [{"champion":"","build":"","card":"","why":""}],
then "Verdict: Pass" or "Verdict: Fix".
