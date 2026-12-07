**Hold the app integration.** The prototype can replace the first completed item on a boots-first line, undo card requirements and enemy counters, and recommend buying a stat whose conversion removes it. Part B passes the declared point-estimate gate at **+0.608 percentage points** with a bootstrap interval of **[−0.042, +1.187]**. It compares historical purchase cohorts and leaves the enemy-aware overlay path untested.

## P1

- **`stat-items.mjs:76–84`, `src/app/augmentTree.ts:645–697` — The pass can undo choices `adaptItems` just protected.** `i > 0` protects the first array entry, so boots-first lines expose the first non-boot item. Every other non-boot slot is eligible even if it holds a quest requirement, a needed item, or an enemy counter. `LINE_KEEP` scores tags and cannot preserve the purpose of those items. **Fix:** Carry protected slots through `adaptItems` and exclude them and the first non-boot slot from replacement.
- **`stat-items.mjs:35–44`, `src/ai/cardMathData.ts:5` — Three conversions get full credit for a source the card removes.** ADAPt and escAPADe encode removal as a separate zero multiplier, as does the current Purist – Caster model. The walker ignores those multipliers. With the encoded weights, ADAPt’s AD pull goes from **1.038** to **0.193** after AP amplification and AD loss, escAPADe’s AP pull goes from **0.966** to **0.110** after AD amplification and AP loss, and Purist’s AS pull goes from **0.693** to **−0.307** if the encoded AS loss is correct. The Purist source note leaves that loss uncertain. **Fix:** Compute a signed marginal value across the conversion and multiplier ops, and resolve Purist’s source-loss semantics before using it to suggest items.

## P2

- **`stat-items.mjs:35–46` — The reader misses real scaling and overstates conditional scaling.** Heavy Hitter’s HP damage, Armored Impact’s bonus-armor damage, Double Tap’s crit-triggered repeat, and Big Shot’s AS-to-crit-damage conversion are outside the implemented paths. The blanket `respawn` match suppresses Mad Scientist even though its active state works during fights. Kill Secured gets full `0.60` MS weight for a chase-only effect, and Ominous Pact’s low-health maximum is treated as permanent. **Fix:** Read typed effect dependencies with their conditions and use the active state or explicitly bounded uptime when valuing them.
- **`stat-items.mjs:19–24,40–46`, `T416-free-build/compose.mjs:10–31` — The units mostly line up, but several valuations mix different quantities.** Crit and AS are fractions in card ratios, while AP, haste, and flat MS are points. The ×100 conversion from T416’s percentage-point prices is correct. Flat and percentage MS already use different prices on the item side, and the shared `vamp` tag lets lifesteal and omnivamp stand in for each other. `item_mana` also gets scored with the generic capped mana tag. For No Mana, No Problem, the explicit `replace` subtraction is right, but the following +15% AP multiplier raises mana’s weight from `0.554` to `0.787`. **Fix:** Keep stat basis and units through item scoring, and value converted output after its applicable multipliers.
- **`stat-items.mjs:66–89` — Same kind and `LINE_KEEP` leave meaningful holes.** `ITEM_KIND` is a damage classification. It allows a carry’s defensive slot to become a different tank item and an AP caster’s burn item to become an on-hit item. `off` only checks the requested AD/AP tag, and an item's own tags help set the baseline used to judge its replacement. The rule can trade away penetration, anti-heal, or a key passive, and it credits excess crit. Boots match `winBoots`’ kind buckets, but this second pass can reverse an enemy-specific boot choice. **Fix:** Evaluate swaps against the remaining line and champion role, retain protected item functions and enemy-selected boots, and price only usable crit.
- **`stat-items.mjs:60,80–89` — Listed unique groups are checked against the current output for non-boots, but aliases and quest exemptions are missing.** A transformed Tear item and its base-family counterpart can evade the raw-name check if both enter the applicable pool or line. I found no reproduced clash between two names directly listed in the same group. **Fix:** Reuse a single canonical unique-group check across both passes, including transforms and quest exemptions.
- **`test.mjs:24–25,36–41` — The gate mixes boots-only changes with changed non-boot sets.** A boots-only row contributes zero item gain and can enter both win cohorts. That dilutes the item-agreement result and can change the win contrast because the cohorts have different denominators. The win contrast also compares players who chose different purchases, even after residualization. **Fix:** Gate on changed canonical non-boot sets, report boots separately, and describe the win result as an association among historical purchasers.

## P3

- **`stat-items.mjs:72–84`, `test.mjs:19` — Multiple open stats are order-dependent, and the test cache hides that dependency.** A multi-stat replacement can cover a second open stat, yet the loop still processes it. If the single weakest slot has no valid replacement, the rule never tries another eligible slot for that stat. Held-card traversal can change the result, while the test caches by sorted held IDs. **Fix:** Choose the best valid swap across currently open stats and eligible slots, then recompute which stats remain open.
- **`stat-items.mjs:29–38,63` — Twin deduplication works for records in the loaded map, but field selection uses source-array order.** A twin with empty ops or a less useful note can shadow the populated record. **Fix:** Resolve each twin family once using the app’s canonical IDs and an explicit preference for populated mechanics and notes.
- **`stat-items.mjs:12,58–59` — The scoring rule is generic, but boot classification embeds item names.** **Fix:** Share boot type and damage-kind metadata with `winBoots`.
- **`test.mjs:16–17,28–35,42–53` — No findings on the split, T422 grouping, or bootstrap mechanics.** The split uses `id % 4 == 1` for A and `== 3` for B. The harness loads the supplied priors, groups by the declared variables, and resamples whole games 400 times with seed `12345`, recomputing residuals each time. `players` counts the baseline rows before the card-demand filter, so the report denominator is broader than the declared eligible cohort.

## Ten largest `w` values

Computed from the current prototype with the repository’s augment snapshot in place of the inaccessible runtime twin map. These are per-card, per-stat values.

| Card | Stat | `w` | Verdict |
|---|---|---:|---|
| Protein Shake | MR | 1.050 | Conversion arithmetic checks out. The score assumes full value from the resulting heal and shield power, regardless of kit. |
| ADAPt | AD | 1.038 | Too high. The conversion and AP multiplier leave about **0.193** after the encoded AD loss. |
| Jeweled Bracelet | Crit | 1.000 | Too high relative to Gauntlet. The chosen-ability coverage is already reflected in `extra: 0.15`, versus Gauntlet’s `0.45`. |
| Jeweled Gauntlet | Crit | 1.000 | Plausible as a heuristic for a spell-heavy build. The fixed value ignores ability contribution and crit headroom. |
| Vulnerability | Crit | 1.000 | Too broad. The value depends on how much eligible item and damage-over-time output the build has. |
| escAPADe | AP | 0.966 | Too high. The conversion and AD multiplier leave about **0.110** after the encoded AP loss. |
| Mind to Matter | Mana | 0.954 | Correct for retained mana at 0.5 HP per point. Needs a mana-user check. |
| Protein Shake | Armor | 0.945 | Conversion arithmetic checks out. Same heal and shield utilization issue as MR. |
| Don’t Blink | Move speed | 0.833 | The units check out for flat MS. This is the full marginal pull while faster than the target, using the assumed damage price. |
| Crit ’n Cast | Crit | 0.767 | **0.267** comes from haste and **0.500** from the blanket crit-list bonus. The card data shows one scaling effect, so the extra half double counts it. |

## Ten changed lines

Both scripts failed on the external item cache. I reran them in memory using reconstructed item descriptions from the repository’s saved item data. That reproduced all six example pairs but yielded **720/3,687** changed lines versus the README’s **676/3,687**. The first six rows are from the reconstructed examples, which start at `buildLine`. The last four are from the same replay after `adaptItems`.

| Line | Swap | Verdict |
|---|---|---|
| Galio + Tap Dancer | Thornmail → Dead Man’s Plate | Sensible MS interaction if the line can spare anti-heal. |
| Annie + Purist – Caster | Liandry’s → Nashor’s Tooth | Reject under the current AS-loss model. It sacrifices burn and buys on-hit on a caster for an overvalued conversion. |
| Fiddlesticks + Giant Slayer | Liandry’s → Lich Bane | Reject. MS gets a multiplier, but the swap trades burn for a basic-attack proc without kit support. |
| Olaf + Fortified | Mercury’s → Steelcaps | Sensible armor trade into physical attacks. Preserve Mercury’s if the overlay chose it for the enemy. |
| Wukong + Jeweled Gauntlet | Trinity Force → Infinity Edge | Conditional. Crit serves the card, but losing Spellblade, health, and haste is a substantial core trade. |
| Miss Fortune + Tap Dancer | Lord Dominik’s → Youmuu’s | Conditional. MS feeds Tap Dancer, but the trade gives up percentage penetration and crit. Preserve the penetration when it answers frontline. |
| Olaf + Don’t Blink | Spirit Visage → Force of Nature | Conditional. MS and MR fit, but the swap gives up the healing amplifier on a sustain champion. |
| Olaf + Mind to Matter | Spirit Visage → Winter’s Approach | Reject as a generic swap. Mana supplies HP, but the line trades away MR and healing amplification for a Tear item. |
| Galio + No Mana, No Problem | Liandry’s → Luden’s Echo | Plausible on the burst line. Purchased mana converts to AP, with a clear trade from sustained burn to burst. |
| Urgot + Mind to Matter | Jak’Sho → Winter’s Approach | Reject on the shown line. It already has HP from Heartsteel and Warmog’s, and this removes its dedicated mixed-resist item. |

No files changed.