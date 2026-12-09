# T434: is the tree correct? (owner 2026-12-09 «اللي يهمني هو الشجرة نفسها هل هي صحيحة»)

Audit of release v0.1.223 tree on EVEN ids only (scratchpad tree-audit.mjs). Odd ids not touched, kept for confirmation.
- Rule audit (T423 rules): 456 builds, 0 rule breaks (T431 release run).
- Items: holders of 2+ of a line's cards (40+ players) vs the line's items: 2 of 456 lines list 2+ items those holders buy < 8%:
  Sona «درع النغم» (Jak'Sho 7%, Locket 5%; they buy Moonstone 83%, Diadem 81%), Lucian «لوشيان الساحر» (Fiendhunter Bolts 4%,
  Hexplate 1%; they buy Infinity Edge 92%, Essence Reaver 60%).
- Cards: of 4,708 card-line memberships, 21 (19 cards) have holders on that champion winning clearly less than the champion's other
  players (n >= 150, 95% interval below 0). Worst: Kai'Sa Glass Cannon -9.3, Shen Echo Cast -8.4 (T431 new line), Lich Brain on 412
  -6.5, Miss Fortune Firebrand -6.0, Kayn Jeweled Bracelet -5.9. Holder-vs-others is confounded (who takes the card); to confirm on odd ids.

## Confirmation on odd ids part a (same audit, HALF=a)
- Cards: part a flags 29; only 1 of the 21 even-id flags repeats (Ashe «سهم السحر» Recursion). Card-level "holders lose" flags are
  noise at this size: no card change.
- Items: Lucian «لوشيان الساحر» repeats (Fiendhunter Bolts 3%, Hexplate 3%; holders buy Infinity Edge 93%, Essence Reaver 65%).
  It is a T431 new line built from 3 holders. Sona «درع النغم» does not repeat; Smolder «قنّاص المهارات» appears on part a only.
- Reading: the confirmed item error comes from the thin-evidence new lines (items from < 20 players). General fix to test: their
  items from players holding 2+ of the line's cards (even ids), then the app checks on part a and part b.

## Ties at 100 (owner «ايوه» to studying the tie) — scratchpad tie100.mjs, release tree, 1,609 creator rounds (real offers)
- fitPercent clamps the raw fit to 0-100. Shown at 100: 6.7% of offered cards; a round with 2+ cards at 100: 1.2%; top value tied:
  2.2% of rounds (35). In those, the raw (unclamped) order picks the creator's card 19 of 34. fitOffer already orders by raw fit, so
  the first card listed is the raw best; only the shown number ties. Rare in real offers: no change proposed.
