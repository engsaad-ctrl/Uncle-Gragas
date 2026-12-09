# Review task 3 (T431 stages 1-2 into the app, source 4)

Read-only review. Findings as P1/P2/P3 with file:line, then "Verdict: Pass" or "Verdict: Fix".

Read RESULTS.md sections from "Source 4" to the end first (declared methods, runs 1-6, part b result). Then:
1. add-missing.mjs — pairs whose one card is in a published build: the other card is added (membership), rule-checked (T423 rules.mjs).
2. add-lines.mjs + names.json — at most one new line per champion; the owner's accepted pairs (owner-judgements.md) win.
3. apply-builds-t431.mjs — copy of T420 apply-builds.mjs; tie rule (old lines win ties) and NEW_NO_LT (new lines take no line-table
   holders).
4. strength-newlines.mjs — after make-strength: new lines' base -50 (NEW_BASE=floor), only member cards keep terms on new lines.
5. find-strong.mjs STAT modes (tank / cc / heal) and the source 4 numbers in RESULTS.md.
6. الدروس-المستفادة.md section "ثالثاً" (lessons 14-16): do the sentences match the numbers in RESULTS.md?
The pipeline that built the app copy: scratchpad t431-pipeline.ps1 (summarised in RESULTS.md).

Questions:
- Leaks: anything chosen or tuned on part b? (Runs 1-6 were tuned on part a; part b was run once with run 6.)
- Does any rule change the old lines' behaviour beyond what RESULTS.md states? (e.g. make-strength's own item tie-splitting now sees
  the new lines and moves old lines' base strength.)
- Are new lines (never shown by line rules) still correct on the tree page and in fitOffer card advice? Any app path that can still
  show a new line, or that breaks with 3+ lines?
- Any wording in RESULTS.md or the lessons stronger than the numbers.
