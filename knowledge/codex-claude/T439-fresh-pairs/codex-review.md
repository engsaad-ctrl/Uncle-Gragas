The +4.78-point gap [3.31, 6.17] is credible as a pooled association among part-b holders who finished at least three items. It applies to the 220 pairs carried forward from part a. I verified that those 220 are exactly the positive part-a pairs and that the part-b report contains all 220. The within-champion gap was +4.58 points [2.98, 5.94], which makes champion mix an unlikely explanation for the full gap. The underlying games were unavailable for a rerun. [RESULTS.md](/D:/UncleGragas/code/knowledge/codex-claude/T439-fresh-pairs/RESULTS.md:16)

**Method findings**

- **P2** `pairs3.mjs:39–43, 67–77` measures the residual win rate of pair holders. It cannot isolate the incremental value of combining the two cards. A strong single card, the other augments held, and selection into the three-item cohort can all contribute to the gap. The within-champion and exclusive comparisons address champion mix and overlapping holders separately. For a pair-level replication claim, compare both cards, each card alone, and neither within champion and comparable pick opportunities. [pairs3.mjs](/D:/UncleGragas/code/knowledge/codex-claude/T439-fresh-pairs/pairs3.mjs:67)
- **P2** `pairs3.mjs:22–28, 55, 60–61` drops direct interactions through omitted tags and discards every otherwise eligible pair after each champion’s first two. Both directional link checks are unreachable because every allowed `gives` → `uses` match already satisfies the union-overlap check. The card-sharing check is also redundant for distinct two-card pairs, so the cap is what removes the extra pairs at that stage. [pairs3.mjs](/D:/UncleGragas/code/knowledge/codex-claude/T439-fresh-pairs/pairs3.mjs:22)
- **P3** `pairs3.mjs:35–43, 75–84` pools the two FRESH sources without source or patch in the residual strata. Source differences can contribute to the gap if pair holders and existing-build holders are distributed differently across them. Report each source separately and compare both holder groups within champion and source as a sensitivity check. [pairs3.mjs](/D:/UncleGragas/code/knowledge/codex-claude/T439-fresh-pairs/pairs3.mjs:35)
- **P3** `pairs3.mjs:86–89` requires a positive candidate interval and a positive point estimate for the gap. That gate can pass when the gap interval crosses zero. It matches the declaration, and part b clears the stronger gap-interval criterion anyway. Future reports should distinguish those two claims. [pairs3.mjs](/D:/UncleGragas/code/knowledge/codex-claude/T439-fresh-pairs/pairs3.mjs:86)

**Rule proposals**

Prioritize the theme gate and the cap. Of the recorded misses, 3,725 theme rejects and 2,279 cap rejects already had at least 100 TRAIN holders. The holder floor removed more rows overall, but all had 30–59 holders. Test each change separately within TRAIN and judge the additions on an internal holdout. The 31 pairs below all had at least 100 TRAIN holders. Their card texts and kit interactions make them candidates for replication.

```json
{
  "rules": [
    {
      "name": "Allow directed damage-over-time links",
      "change": "Pass the theme gate when one card gives dot and the other uses dot. Apply this check outside the shared LINK overlap.",
      "why": "Infernal Conduit ticks can build Erosion shred, and BEES!!! supplies damage over time for Vulnerability to crit."
    },
    {
      "name": "Allow directed movement-speed links",
      "change": "Pass the theme gate when one card gives move_speed and the other uses move_speed. Apply this check outside the shared LINK overlap.",
      "why": "Leg Day directly feeds Don't Blink's speed-difference damage. Lillia can widen that difference with her Q movement-speed stacks."
    },
    {
      "name": "Allow two extra well-sampled pairs per champion",
      "change": "Keep the current first two selections, then append up to two more otherwise eligible pairs with at least 100 TRAIN holders, ranked by unrounded shrunk residual.",
      "why": "The two-pair cap drops well-sampled interactions such as bonus armor feeding Armored Impact on Rammus and max health feeding Heavy Hitter on Mundo."
    }
  ],
  "pairs": [
    {"c":63,"cards":[1028,1045],"names":["Erosion","Infernal Conduit"],"why":"Conduit ticks add Erosion stacks during Blaze, and the resulting MR shred amplifies both burns."},
    {"c":90,"cards":[1028,1045],"names":["Erosion","Infernal Conduit"],"why":"Conduit adds shred-building ticks while Malzahar refreshes E with Q or R, letting the sustained magic damage benefit from lower MR."},
    {"c":143,"cards":[1028,1045],"names":["Erosion","Infernal Conduit"],"why":"Conduit ticks keep stacking shred after Zyra lands Q or E, helping the magic damage from plants left attacking the same target."},
    {"c":50,"cards":[1028,1045],"names":["Erosion","Infernal Conduit"],"why":"Conduit adds damage ticks that build shred while Swain's R keeps draining the same targets."},
    {"c":17,"cards":[1028,3086],"names":["Erosion","BEES!!!"],"why":"Bee ticks add shred stacks alongside Teemo's poison, and the MR shred increases the magic damage from both."},
    {"c":136,"cards":[1028,3086],"names":["Erosion","BEES!!!"],"why":"Bee ticks layer shred onto targets held in Singularity, amplifying the follow-up magic damage from Breath of Light."},
    {"c":901,"cards":[1092,3086],"names":["Vulnerability","BEES!!!"],"why":"Vulnerability lets the bee damage over time crit, and evolved Q splash can deliver the hive into a clump."},
    {"c":41,"cards":[1092,3086],"names":["Vulnerability","BEES!!!"],"why":"Vulnerability lets the swarm ticks crit, adding a use for the crit Gangplank already builds for barrels."},
    {"c":15,"cards":[1036,1092],"names":["Firebrand","Vulnerability"],"why":"Vulnerability enables Firebrand burn crits, and Sivir's attack-speed boost during Ricochet helps stack the burn on her primary target."},
    {"c":876,"cards":[1026,1305],"names":["Don't Blink","Leg Day"],"why":"Leg Day adds to Lillia's Q movement-speed stacks, widening the speed gap that drives Don't Blink damage."},
    {"c":74,"cards":[1103,1104],"names":["Bread And Butter","Minionmancer"],"why":"Choosing Q for Bread And Butter replenishes turret charges faster, and Minionmancer strengthens each deployed turret."},
    {"c":36,"cards":[1041,1181],"names":["Goliath","Heavy Hitter"],"why":"Goliath's extra max health feeds Heavy Hitter on Mundo's E attack reset and also increases his R healing."},
    {"c":98,"cards":[1041,1181],"names":["Goliath","Heavy Hitter"],"why":"Goliath turns max health into extra Heavy Hitter damage on Shen's three empowered Q attacks."},
    {"c":89,"cards":[1041,1181],"names":["Goliath","Heavy Hitter"],"why":"Goliath feeds Heavy Hitter's max-health scaling on the attack Leona uses to deliver her Q stun."},
    {"c":14,"cards":[1181,1353],"names":["Heavy Hitter","Tank Engine"],"why":"Tank Engine adds max health on top of Sion's W passive, feeding Heavy Hitter on attacks after his Q or R engage."},
    {"c":111,"cards":[1181,1353],"names":["Heavy Hitter","Tank Engine"],"why":"Tank Engine health strengthens both Nautilus's W shield and Heavy Hitter damage on his rooting and W-reset attacks."},
    {"c":36,"cards":[1152,1181],"names":["Steel Your Heart","Heavy Hitter"],"why":"Once the Heartsteel quest completes, the multiplied health stacks increase Heavy Hitter damage on Mundo's E reset."},
    {"c":223,"cards":[1152,1181],"names":["Steel Your Heart","Heavy Hitter"],"why":"Heartsteel quest health feeds Heavy Hitter on the close-range attacks Tahm uses to build his passive stacks."},
    {"c":33,"cards":[3049,3265],"names":["Armored Impact","Fortified"],"why":"Fortified increases the armor feeding Armored Impact, while Rammus's W and taunt set up the empowered attack."},
    {"c":412,"cards":[3049,3265],"names":["Armored Impact","Fortified"],"why":"Fortified multiplies bonus armor from Thresh's souls, increasing the Armored Impact hit he can weave after Flay."},
    {"c":89,"cards":[3049,3265],"names":["Armored Impact","Fortified"],"why":"Fortified and Leona's W supply armor for Armored Impact, which she can deliver with her Q attack."},
    {"c":45,"cards":[1030,1390],"names":["Eureka","Phenomenal Evil"],"why":"Phenomenal Evil and Veigar's passive build AP for Eureka, and the haste gives him more Q casts to build AP again."},
    {"c":63,"cards":[1030,1390],"names":["Eureka","Phenomenal Evil"],"why":"Brand's area spell hits build Phenomenal Evil AP for Eureka, whose haste lets him cast another damaging rotation sooner."},
    {"c":161,"cards":[1030,1390],"names":["Eureka","Phenomenal Evil"],"why":"AP from Phenomenal Evil feeds Eureka's haste, giving Vel'Koz more Q and W poke opportunities to gain AP and stack his passive."},
    {"c":101,"cards":[1048,1415],"names":["Jeweled Gauntlet","Twin Fire"],"why":"Gauntlet crit chance increases Twin Fire's missile scaling, and Twin Fire's crit chance makes Xerath's Q and R crit more often."},
    {"c":134,"cards":[1048,1415],"names":["Jeweled Gauntlet","Twin Fire"],"why":"The two cards feed each other's crit scaling on Syndra's repeated Q poke and Q–E burst."},
    {"c":41,"cards":[1092,1336],"names":["Vulnerability","Upgrade Infinity Edge"],"why":"Vulnerability supplies crit chance for the Infinity Edge upgrade, while Gangplank's critting barrels can use the extra crit damage."},
    {"c":29,"cards":[1225,1328],"names":["Dual Wield","Critical Rhythm"],"why":"Critical Rhythm speeds up the attacks that produce Dual Wield projectiles, and Twitch's Q lets him start the loop quickly out of stealth."},
    {"c":110,"cards":[1022,1225],"names":["Deft","Dual Wield"],"why":"Deft produces more Dual Wield projectiles per second, each carrying a partial application of Varus's W on-hit damage."},
    {"c":96,"cards":[1071,1225],"names":["Scopier Weapons","Dual Wield"],"why":"Extra range gives Kog'Maw more time on target during W, and Dual Wield carries a partial application of W's max-health on-hit."},
    {"c":222,"cards":[1071,1081],"names":["Scopier Weapons","Tap Dancer"],"why":"Extra range helps Jinx keep landing attacks while she kites, sustaining Tap Dancer's movement-speed stacks."}
  ]
}
```

Verdict: Pass