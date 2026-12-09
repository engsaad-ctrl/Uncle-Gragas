# Re-review 5 (T436 part 2) after codex-review4.md (Verdict: Fix)
Read-only. Updated diff vs 0acc72c: knowledge/codex-claude/T436-weapon-of-destiny/diff-late.patch (applies). Answer to P2: the overlay's late
gate now reads the held legendaries' names (destinyOptions ids -> data.items enName) and stays closed when one of them is a DESTINY_SECOND
item (Runaan's Hurricane or Infinity Edge), so a bought item is never moved into the slot. The first slot is left as the plan shows it
(owner: do not change the first item). tsc and tests pass (1,622). Findings P1/P2/P3 with file:line, then "Verdict: Pass" or "Verdict: Fix".
