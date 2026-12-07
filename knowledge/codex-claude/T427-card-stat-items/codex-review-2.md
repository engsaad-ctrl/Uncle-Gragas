**Don’t ship the app patch yet.** The stat pass can replace an enemy counter already on the line, and the app can accept incompatible Tear items under different names. The saved Part B report passes the declared threshold at **+1.062 percentage points** with a bootstrap interval of **[+0.154, +2.056]**. That result describes historical purchasers under the no-enemy harness.

## P1

- **Enemy protection is partly fixed.** `src/app/augmentTree.ts:668,700` locks inserted counters, changed boots, required items, and kept soft picks for the stat pass. An enemy counter already on the line skips insertion and never gets locked. A boot that `winBoots` evaluated and retained can also be replaced. **Fix** — Lock counters that satisfy active enemy needs, including existing items, and protect the boots when `winBoots` has an applicable enemy matchup.
- **Signed conversions are partly fixed.** `stat-items.mjs:48–53` correctly gives ADAPt AD **0.1935**, escAPADe AP **0.1103**, and No Mana, No Problem item mana **0.7866**. Purist – Caster nets about **−0.307** under the encoded AS loss, so it emits no AS pull. That loss remains unresolved in the card data. **Fix** — Confirm whether Purist consumes AS before enabling an AS recommendation for it. Its current omission is acceptable to ship.

## P2

- **Unique-group handling is still open.** `src/app/statItems.ts:19,54`, `src/app/augmentTree.ts:532,702–713` check raw names. Muramana, Seraph’s Embrace, and Fimbulwinter are eligible `winItems` inputs, so the alias gap exists on the app path. `uniqueOnly` shares the gap and honors quest exemptions that the stat search ignores. Cleanup can also move or replace items after the stat pass has evaluated its locks. **Fix** — Use a shared canonical, quest-aware conflict check, and run the stat pass on the cleaned line with the surviving locks.
- **Effect coverage and conditions are partly fixed.** `stat-items.mjs:28,43,53–60` correctly scales Bracelet to **0.3333**, Vulnerability to **0.5000**, Crit ’n Cast to **0.2667**, and Kill Secured to **0.3000**. Ominous Pact still receives its full **0.3570** low-health MS value because “based on missing health” misses the regex. Don’t Blink receives **0.8333** despite requiring a speed advantage. Mad Scientist is still excluded by `respawn`. Big Shot’s AS conversion remains unpriced, and Upgrade Infinity Edge loses its crit fallback because an unsupported conversion suppresses it. **Fix** — Apply conditions to the affected effect, use Mad Scientist’s active state when available, and suppress the crit fallback only when a supported mechanic supplies crit pull.
- **Stat units and crit headroom are partly fixed.** `stat-items.mjs:19–21,88`, `src/app/statItems.ts:35–38` use the right crit and AS units and cap item crit against the other items. The cap leaves out crit granted by held cards, including Gauntlet’s 25%. Flat and percent MS, lifesteal and omnivamp, and purchased versus generic capped mana still share item tags. **Fix** — Include held-card crit in headroom and preserve the stat basis through item scoring.
- **Swap safeguards are partly fixed.** `stat-items.mjs:85–108`, `src/app/statItems.ts:29–56` protect the first non-boot slot and preserve sole sources of recognized tags. `LINE_KEEP` still scores against the original line, including the outgoing item, and a second source of a tag can allow the stronger source or a role-defining passive to leave. **Fix** — Score fit against the surviving items and add role or passive constraints where the item data supports them.
- **The rerun fixes cohort reporting but does not replay the app.** `test.mjs:24–29,40–43` runs the prototype **after** `uniqueOnly` and approximates locks as final items absent from the original line plus every needed-item candidate. The app runs **before** cleanup and uses `pinned`, `kept`, and actual swap history. The approximation can overlock soft alternatives and miss items selected by an earlier swap. **Fix** — Replay the exact app stages and compare sorted canonical non-boot sets, with boots counted separately.

The README’s omissions for **Heavy Hitter, Armored Impact, and Double Tap** are acceptable to ship as missing recommendations. Heavy Hitter and Armored Impact have numeric scaling, while Double Tap has a typed crit-triggered repeat. The gap is in what the reader supports. Untagged passives such as **Rylai’s slow** are acceptable as a documented scoring limit. **Unique-group aliases are not acceptable to defer** because they can produce an incompatible build.

## P3

- **Non-boot search order is fixed for item selection.** `stat-items.mjs:94–112` checks every free slot and candidate, takes the largest eligible gain, and recomputes open stats. **No findings** on that search or on first non-boot and lock enforcement within the stat pass. The boot search at `stat-items.mjs:115–119` ranks before filtering for a stat improvement, so the top boot can mask a valid runner-up. **Fix** — Filter boots for a positive usable wanted-stat gain before ranking.
- **Twin selection is partly fixed.** `stat-items.mjs:34–45` prefers populated mechanics by top-level op count. Note selection and tied mechanics still follow source order. The sorted-held cache at `test.mjs:19` also conflates inputs whose app processing can differ by order, including competing requirements. **Fix** — Resolve twin mechanics and notes deterministically, and preserve held order in the cache key.
- **Shared boot kinds are fixed. No findings.** `src/app/statItems.ts:12–14` supplies the same `BOOT_KIND` to both passes. The app import graph is acyclic. The alternate line uses the same `adaptItems` path in both renderers, though the harness covers only the main line and the alternate is selected for distinctness before adaptation. The Arabic template is valid UTF-8 and renders `بطاقتك تكبر مع …: [in] بدل [out].` **No findings** on the wording or interpolation.
- **Split, grouping, bootstrap, and reporting. No findings.** `test.mjs:31–57` uses the declared odd-ID split, grouping, and 400 whole-game resamples with seed `12345`. It reports eligible players and separates boots-only changes. The README discloses the second look at Part B and describes the win contrast as observational.

## Ten largest `w` values

From the generated app table, counting each twin family once. Four entries tie at the cutoff.

| Rank | Card | Stat | `w` |
|---:|---|---|---:|
| 1 | Protein Shake | MR | 1.0500 |
| 2 | Jeweled Gauntlet | Crit | 1.0000 |
| 3 | Mind to Matter | Mana | 0.9536 |
| 4 | Protein Shake | Armor | 0.9450 |
| 5 | Don’t Blink | Move speed | 0.8333 |
| 6 | No Mana, No Problem | Item mana | 0.7866 |
| 7 | Gift of the Drowned | HP | 0.5618 |
| 8= | Vulnerability | Crit | 0.5000 |
| 8= | Critical Missile | Crit | 0.5000 |
| 8= | Twin Fire | Crit | 0.5000 |
| 8= | Big Shot | Crit | 0.5000 |

I checked the generated table against the checked-in card ops and inspected the saved reports. The sandbox denied access to the external item cache, so I could not independently reproduce the parity run or the game rerun. No files changed.