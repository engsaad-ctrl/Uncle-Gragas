# Review task (T436): Weapon of Destiny first item in the shown buy order

Read-only. Diff vs repo HEAD (df9e99b): knowledge/codex-claude/T436-weapon-of-destiny/diff.patch, plus three overlay.ts call sites that
now pass held cards: overlay.ts:849 buyOrder(line.items, d.champion?.id, held), :1180 buyOrder(items, d.champion?.id, [...picked]),
:1188 alt row with [...picked]. Evidence and the declared check: knowledge/codex-claude/T436-weapon-of-destiny/RESULTS.md (Collector failed
part b and was dropped). The rule changes order only, never the item set; it runs after adaptItems like T429. tsc and tests pass.
Questions: correct in every caller (are held ids the same numbering as 3081; twin ids for this card)? Should it apply when the card was
taken late (first legendary already built)? Any caller left without held cards that shows the build (treeView, phone page)? Is placing it
before stacking items (Heartsteel) justified by RESULTS.md? Findings P1/P2/P3 with file:line, then "Verdict: Pass" or "Verdict: Fix".
