# T436 Weapon of Destiny (owner 2026-12-09: which item is best when WoD is the first card; change builds)
Card text: your first legendary item becomes the weapon; its stats grow when a champion you damaged in the last 3 s dies. Cannot be sold.
Method (wod-first-item.mjs): first finished item (2000+ gold, not boots) of WoD-as-first-card players vs same champion's players without
WoD with the same first item; pooled within champion; items with 300+ WoD-first players. Found on even ids, confirmed on odd part a.
Part b not used yet (kept for the final check of any change).
- Confirmed gains (both halves, interval above 0): Blade of The Ruined King +7.3 / +10.7, Lord Dominik's Regards +9.4 / +9.4,
  The Collector +5.3 / +6.9, Endless Hunger +5.0 / +7.8, Hubris +3.5 / +5.0.
- Not confirmed: Malignance +5.4 / -2.0, Rod of Ages +5.4 / (n<300), Statikk Shiv, Bloodthirster, Dusk and Dawn (part a n<300).
- Small or none: Infinity Edge +1.4 / +1.9, Luden's, Shadowflame, Heartsteel, Trinity Force, Rabadon's. AP items: none confirmed
  (Stormsurge +1.0 / +4.5 mixed).
Reading: the weapon works best as an AD item with armor pen or on-hit (BotRK, LDR, Collector, Hubris, Endless Hunger), not as crit
(Infinity Edge) or AP burst items. Caveat: comparison inside the same first item and champion; who takes WoD can still differ.

Declared before part b (owner «من خلال المعلومات اللتي لديك» = decide from what we have): rule = with WoD held, the first non-boot
shown item becomes the first of LDR, BotRK, Endless Hunger, Collector, Hubris found in the shown items. Pass on part b if each of the
5 that has 300+ players there gains more than Infinity Edge and above 0 (point estimate).
Part b result: LDR +9.2, BotRK +6.0, Endless Hunger +5.4, Hubris +5.1 pass (above Infinity Edge +3.1 and 0). The Collector +2.3 FAILS
(below Infinity Edge): dropped from the list. The declared 5-item rule did not pass as declared; the 4-item list is what all three
halves agree on (LDR 9.4/9.4/9.2, BotRK 7.3/10.7/6.0, Endless Hunger 5.0/7.8/5.4, Hubris 3.5/5.0/5.1). Heartsteel mixed (0.2/0.8/5.0).

Change (isolated copy, diff.patch): buyOrder moves the first of LDR, BotRK, Endless Hunger, Hubris to the first item place when Weapon of
Destiny is the FIRST card and no stacking item is shown; overlay only while no legendary is held and no weapon is named. Order only, item set
unchanged. tsc and tests pass (1,620). Codex: review 1 Fix, review 2 Fix, review 3 Pass (P3 comment fixed).

## Taken as 2nd or 3rd card (owner 2026-12-09: keep the first item, change the 2nd or 3rd)
Declared: wod3.mjs LATE=1, SLOT=1 (second finished item; players' items list order as the proxy) and SLOT=2. Found on even ids;
an item passes if its gain is above the weighted mean gain of all items in that half on part a AND part b.
Result (gain / weighted mean of all items, even | a | b; "-" = under 300 players in that half):
- 2nd item: Runaan's Hurricane 5.9/2.3 | 9.1/3.0 | 7.1/-0.1 PASS. Infinity Edge 4.4/2.3 | 5.5/3.0 | 1.0/-0.1 PASS (weak).
  Hubris, Axiom Arc, Guinsoo's, Manamune, Archangel's: under 300 on a or b, not confirmed.
- 3rd item: Infinity Edge 7.4/3.3 | 3.6/2.4 | 2.5/1.7 PASS (weak). Lord Dominik's 6.0/3.3 | 6.9/2.4 | 1.7/1.7 FAIL (not above). Stormsurge FAIL.
Reading: Runaan's bolts damage up to 3 champions, so more deaths count as "damaged in the last 3 s" and the weapon grows faster.
Rule: Weapon of Destiny as the 2nd or 3rd card -> the first item stays; Runaan's Hurricane, else Infinity Edge, moves to the 2nd item place
when the shown line has it.
Part 2 change (isolated copy, diff-late.patch): rule above in buyOrder; F7 gate: at most one legendary held and it is not Runaan's or IE.
tsc and tests pass (1,622). Codex review 4 Fix (bought item could move), review 5 Pass.
