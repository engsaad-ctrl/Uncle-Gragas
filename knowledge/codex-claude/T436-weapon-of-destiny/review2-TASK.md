# Re-review (T436) after codex-review.md (Verdict: Fix)
Read-only. Updated diff: knowledge/codex-claude/T436-weapon-of-destiny/diff.patch (overlay.ts call sites unchanged from review 1).
Answers: P2-1 the rule now needs Weapon of Destiny as the FIRST held card (held[0]), which is what was measured; P2-2 treeView rows now
pass held; P2-3 stacking items keep their first place, the Destiny item moves only when no stacking item is shown. The :849 raw-items
text is pre-existing (T429) and left alone. Check that held[0] is the first card picked in every caller (overlay picked Set, champion
page picked Map, tree page held array). Findings P1/P2/P3 with file:line, then "Verdict: Pass" or "Verdict: Fix".
