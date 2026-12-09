# Review task (T436 part 2): Weapon of Destiny taken as the 2nd or 3rd card

Read-only. Diff vs repo HEAD 0acc72c: knowledge/codex-claude/T436-weapon-of-destiny/diff-late.patch. Evidence and declared check:
RESULTS.md section "Taken as 2nd or 3rd card" (Runaan's Hurricane passes on all three halves; Infinity Edge passes weakly; others fail or
too few). Owner 2026-12-09: keep the first item (already bought), change the 2nd or 3rd. Rule: held[1] or held[2] is 3081 -> the first of
Runaan's Hurricane, Infinity Edge found at place 2 or later among non-boot items moves to the 2nd place; order only. Overlay gate
destinyHeld now: first-card case as before; late case while at most one legendary is held. tsc and tests pass (1,622).
Questions: correct for every caller and order case (stacking move first, mana-mage move, item already 2nd, boots)? Gate right? Findings
P1/P2/P3 with file:line, then "Verdict: Pass" or "Verdict: Fix".
