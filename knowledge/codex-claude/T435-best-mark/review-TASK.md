# Review task (T435): «الأفضل» mark on a tied top fit in the F7 offer box

Read-only. Diff: knowledge/codex-claude/T435-best-mark/diff.patch (against HEAD 9dd2f42). Owner 2026-12-09 approved the look («علامة الأفضل»).
fitPercent clamps fit to 0-100, so two offered cards can both show 100 (2.2% of 1,609 creator rounds; knowledge/codex-claude/
T434-tree-correctness/RESULTS.md "Ties at 100"). fitOffer already sorts by the unclamped fit. The change marks the first offered card
«الأفضل» only when the first two shown numbers are equal and the first's unclamped fit is strictly higher. tsc and full tests pass.
Questions: correct in every case (ability keys, enemies, held cards, rows with no tree entry, 2-card offers, top three tied)? Same
inputs as the bar so the mark never disagrees with the shown numbers? Anything else that shows these fits (the full list, the phone
page) that should match? Findings P1/P2/P3 with file:line, then "Verdict: Pass" or "Verdict: Fix".
