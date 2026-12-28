import { afterEach, describe, expect, it } from 'vitest';
import { ITEM_GROUPS } from '../../src/ai/augmentTreesData';
import { adaptItems, ADAPT_FLEX, altLine, altTreeOn, augmentPart, AUG_WEIGHTS, buildLine, lineForOwned, neededItems, fitOffer, fitRaw, popularOther, routeAlt, setAltTree, TEXT_LINK_CAP } from '../../src/app/augmentTree.js';
import { altBuild, altFit, altLinkPoints, altTeam, ALT_TEAM_STEP } from '../../src/app/altTree.js';
import { ALT_CARD_AT, ALT_CARDS, ALT_CHAMPS, ALT_CRITPCT, ALT_ITEM_DEEP, ALT_ITEMS } from '../../src/ai/altTreeData.js';
import { AUGMENT_TREES } from '../../src/ai/augmentTreesData.js';
import { ALT_LINKS } from '../../src/ai/altLinkData.js';

const idOf = (name: string) => Number(Object.keys(ALT_CARD_AT).find((i) => ALT_CARDS[ALT_CARD_AT[i]].n === name));
const champ = (name: string) => Number(Object.keys(ALT_CHAMPS).find((i) => ALT_CHAMPS[i].n === name));
describe('the alternate tree chosen in the settings (T545)', () => {
  afterEach(() => setAltTree(false));
  it('is off unless chosen, and the main tree is untouched by it', () => {
    expect(altTreeOn()).toBe(false);
    const before = augmentPart(3004, [1026]);
    setAltTree(true);
    setAltTree(false);
    expect(augmentPart(3004, [1026])).toEqual(before);
  });
  it('takes its links from its own table when chosen', () => {
    setAltTree(true);
    for (const [id, list] of Object.entries(ALT_LINKS).slice(0, 40)) for (const [ids, v] of list) expect(augmentPart(Number(id), [ids[0]]).link).toBeCloseTo(AUG_WEIGHTS.link * v, 6);
  });
  it('every link goes both ways with the same points and stays within 6', () => {
    for (const [id, list] of Object.entries(ALT_LINKS)) for (const [ids, v] of list) {
      expect(Math.abs(v)).toBeLessThanOrEqual(6);
      for (const p of ids) expect((ALT_LINKS[String(p)] ?? []).some(([back, w]) => back.includes(Number(id)) && w === v)).toBe(true);
    }
  });
  it('changes what a card shows after a held card, and only when chosen', () => {
    const [champion, tree] = Object.entries(AUGMENT_TREES)[0];
    expect(champion).toBeTruthy();
    const pair = Object.entries(ALT_LINKS).flatMap(([id, list]) => list.filter(([, v]) => v <= -4).map(([ids]) => [Number(id), ids[0]] as const))[0];
    const main = fitRaw(tree, pair[0], [pair[1]]);
    setAltTree(true);
    expect(fitRaw(tree, pair[0], [pair[1]])).toBeLessThan(fitRaw(tree, pair[0], []));
    setAltTree(false);
    expect(fitRaw(tree, pair[0], [pair[1]])).toBe(main);
  });
  it('gives the whole number and the items when chosen: the champion, the held cards, nothing from games', () => {
    const tk = champ('Tahm Kench'), tree = AUGMENT_TREES[String(tk)], held = [idOf('Ethereal Weapon'), idOf('Mystic Punch')];
    const mainLine = buildLine(tree, held).items;
    setAltTree(true);
    const row = fitOffer(tree, [idOf('Dual Wield')], held)[0];
    expect(Math.max(0, Math.min(100, Math.round(row.fit)))).toBe(altFit(tk, idOf('Dual Wield'), held).fit);
    expect(row.parts.reduce((s, p) => s + p.n, 0)).toBe(row.fit);
    expect(buildLine(tree, held).items).toEqual(altBuild(tk, held)!.items);
    expect(buildLine(tree, held).items.slice(0, 3)).toContain('Dusk and Dawn'); // the owner's ruling for this pair
    expect(routeAlt(tree, held)).toBeUndefined();
    expect(popularOther(tree, held, buildLine(tree, held))).toBeUndefined();
    expect(altLine(tree, held)).toBeUndefined();
    setAltTree(false);
    expect(buildLine(tree, held).items).toEqual(mainLine);
  });
  it('a card whose condition nothing supplies is dead, and a held card can supply it', () => {
    expect(altFit(champ('Garen'), idOf('Blue Barrier'), []).dead).toBe(true); // no mana
    expect(altFit(champ('Ryze'), idOf('Blue Barrier'), []).dead).toBe(false);
    expect(altFit(champ('Ryze'), idOf('Blue Barrier'), [idOf('Overflow')]).fit).toBeGreaterThan(altFit(champ('Ryze'), idOf('Blue Barrier'), []).fit);
    expect(altFit(champ('Lux'), idOf('Final Form'), [idOf('Back To Basics')]).dead).toBe(true); // the ultimate is locked
  });
  it('every build has boots, known items, one Spellblade, crit within 100% with the cards, and merge pieces first', () => {
    const cards = Object.keys(ALT_CARD_AT).map(Number);
    let seed = 11;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (const c of Object.keys(ALT_CHAMPS).map(Number)) for (let k = 0; k < 4; k++) {
      const held = Array.from({ length: k }, () => cards[Math.floor(rnd() * cards.length)]);
      const b = altBuild(c, held)!;
      expect(b.items.length).toBeGreaterThanOrEqual(3);
      expect(b.items.length).toBeLessThanOrEqual(6 + b.freed);
      expect(new Set(b.items).size).toBe(b.items.length);
      for (const i of b.items) expect(ALT_ITEMS[i], i).toBeTruthy();
      expect(b.items.filter((i) => ALT_ITEMS[i].includes('boots')).length).toBe(1);
      expect(b.items.filter((i) => ALT_ITEMS[i].includes('spellblade')).length).toBeLessThanOrEqual(1);
    }
    const lux = altBuild(champ('Lux'), [idOf("Wooglet's Witchcap")])!;
    expect(lux.items.slice(0, 2).sort()).toEqual(["Rabadon's Deathcap", "Zhonya's Hourglass"]);
    expect(lux.items.length).toBe(7);
    const jinx = altBuild(champ('Jinx'), [idOf("It's Critical"), idOf('Zealot'), idOf('Double Tap')])!;
    expect(jinx.items.filter((i) => ALT_ITEMS[i].includes('crit')).length).toBe(0); // the cards already give 100%
  });
  it('reads the two teams: the enemy and his own side move a card, and only with a reason', () => {
    const sum = (id: number, teams: Parameters<typeof altTeam>[1]) => altTeam(id, teams).reduce((s, r) => s + r.n, 0);
    expect(altTeam(idOf('Firebrand'), undefined)).toEqual([]);
    expect(sum(idOf('Firebrand'), { tanks: 3, cc: 0 })).toBe(ALT_TEAM_STEP); // a burn against tanks
    expect(sum(idOf('Firebrand'), { tanks: 0, cc: 0 })).toBe(0);
    expect(sum(idOf('Fortified'), { tanks: 0, cc: 0, magic: 4 })).toBeLessThan(0); // armor against magic damage
    expect(sum(idOf('Fortified'), { tanks: 0, cc: 0, magic: 0 })).toBeGreaterThan(0);
    expect(sum(idOf('Mystic Guard'), { tanks: 0, cc: 0, magic: 4 })).toBeGreaterThan(0);
    expect(sum(idOf('Goliath'), { tanks: 0, cc: 0, magic: 2, allies: { tanks: 0, cc: 0 } })).toBe(ALT_TEAM_STEP); // no frontline on his team
    expect(sum(idOf('Goliath'), { tanks: 0, cc: 0, magic: 2, allies: { tanks: 2, cc: 0 } })).toBe(0);
    const tk = champ('Tahm Kench'), tree = AUGMENT_TREES[String(tk)];
    setAltTree(true);
    const calm = fitOffer(tree, [idOf('Goliath')], [])[0].fit, need = fitOffer(tree, [idOf('Goliath')], [], { tanks: 0, cc: 0, magic: 2, allies: { tanks: 0, cc: 0 } })[0];
    expect(need.fit).toBe(calm + ALT_TEAM_STEP);
    expect(need.parts.reduce((s, p) => s + p.n, 0)).toBe(need.fit);
  });
  it('a card on one chosen ability asks that ability itself: no projectile, no Spell Split', () => {
    const lux = champ('Lux'), garen = champ('Garen'), split = idOf('Spell Split');
    expect(altFit(garen, split).dead).toBe(true);
    expect(altFit(lux, split).dead).toBe(false);
    expect(altFit(champ('Anivia'), idOf("Terrain'd"), [], 'Q').dead).toBe(true); // her wall is W
    expect(altFit(champ('Anivia'), idOf("Terrain'd"), [], 'W').dead).toBe(false);
    expect(altFit(champ('Zed'), idOf('Bolstered')).dead).toBe(true);
    setAltTree(true);
    const tree = AUGMENT_TREES[String(champ('Anivia'))], t = idOf("Terrain'd");
    expect(fitOffer(tree, [t], [], undefined, { champion: champ('Anivia'), keys: { [t]: 'Q' } })[0].fit).toBeLessThan(fitOffer(tree, [t], [], undefined, { champion: champ('Anivia'), keys: { [t]: 'W' } })[0].fit);
  });
  it('items follow the kit and their own text: no support item on a mage, crit never passes 100 points, one of a kind', () => {
    const lux = altBuild(champ('Lux'))!.items;
    for (const i of ['Dawncore', 'Staff of Flowing Water', 'Moonstone Renewer']) expect(lux).not.toContain(i);
    expect(lux).toContain("Rabadon's Deathcap");
    for (const c of Object.keys(ALT_CHAMPS).map(Number)) {
      const b = altBuild(c)!.items;
      expect(b.reduce((s, i) => s + (ALT_CRITPCT[i] ?? 0), 0)).toBeLessThanOrEqual(100);
      const g = b.map((i) => ALT_ITEM_DEEP[i]?.g).filter(Boolean);
      expect(new Set(g).size).toBe(g.length);
      if (ALT_CHAMPS[String(c)].has.includes('melee')) for (const i of b) expect(ALT_ITEM_DEEP[i]?.nd ?? []).not.toContain('ranged');
    }
  });
  it('the cards turn the build: two damage cards take a support out of support items', () => {
    const nami = champ('Nami'), sup = ['Dawncore', 'Staff of Flowing Water', 'Moonstone Renewer', 'Redemption'];
    expect(altBuild(nami)!.items.filter((i) => sup.includes(i)).length).toBeGreaterThanOrEqual(3);
    const dmg = altBuild(nami, [idOf('Witchful Thinking'), idOf('Phenomenal Evil')])!.items;   // two plain AP cards (review 6: haste and true-damage cards are no AP vote)
    for (const i of sup) expect(dmg).not.toContain(i);
    expect(dmg).toContain("Rabadon's Deathcap");
    // a support card held keeps the support build
    expect(altBuild(nami, [idOf('Group Hug'), idOf('Magic Missile')])!.items.filter((i) => sup.includes(i)).length).toBeGreaterThanOrEqual(3);
  });
  it('full freedom: the cards turn any champion to tank or to the other damage side', () => {
    const tank = altBuild(champ('Nami'), [idOf('Goliath'), idOf('Tank Engine')])!;
    expect(tank.tank).toBe(true);
    for (const i of ['Dawncore', 'Staff of Flowing Water', 'Moonstone Renewer']) expect(tank.items).not.toContain(i);
    const garen = altBuild(champ('Garen'), [idOf('Phenomenal Evil'), idOf('Eureka')])!;
    expect(garen.side).toBe('AP');
    expect(garen.items).toContain("Rabadon's Deathcap");
    expect(altBuild(champ('Garen'))!.side).toBe('AD');
  });
  it('move-speed cards are a direction too: a fast Nami buys move speed, not support items', () => {
    const fast = altBuild(champ('Nami'), [idOf('Leg Day'), idOf('Kill Secured')])!.items;
    expect(fast).toContain('Boots of Swiftness');
    for (const i of ['Dawncore', 'Staff of Flowing Water', 'Moonstone Renewer']) expect(fast).not.toContain(i);
  });
  it('ultimate cards ask for the items that bring the ultimate back sooner', () => {
    const t = altBuild(champ('Tristana'), [idOf('Ultimate Revolution'), idOf('Ultimate Recursion')])!.items;
    expect(t).toContain('Experimental Hexplate');
    expect(t).toContain('Fiendhunter Bolts');
    expect(altBuild(champ('Tristana'))!.items).not.toContain('Axiom Arc');
  });
  it('reads the game numbers: AP cards need AP ratios, doubled crit needs half the crit items', () => {
    expect(altFit(champ('Garen'), idOf('Phenomenal Evil'), []).fit).toBeLessThan(altFit(champ('Lux'), idOf('Phenomenal Evil'), []).fit);
    const crit = (n: string) => altBuild(champ(n))!.items.filter((i) => ["Yun Tal Wildarrows", 'The Collector', 'Infinity Edge', 'Navori Flickerblade', 'Phantom Dancer', "Lord Dominik's Regards", 'Rapid Firecannon'].includes(i)).length;
    expect(crit('Yasuo')).toBeLessThanOrEqual(2);
  });
  it('ultimate cards are worth what the ultimate is worth', () => {
    expect(altFit(champ('Tristana'), idOf('Ultimate Revolution'), []).fit).toBeGreaterThan(altFit(champ('Jayce'), idOf('Ultimate Revolution'), []).fit);
  });
  it('flexible builds: the direction of two held cards lowers the cards that go against it, and partners still to come count', () => {
    const tank = [idOf('Goliath'), idOf('Tank Engine')];
    const pe = altFit(champ('Nami'), idOf('Phenomenal Evil'), tank);
    expect(pe.fit).toBeLessThan(altFit(champ('Nami'), idOf('Phenomenal Evil'), []).fit);
    expect(pe.aheadNote).toBe('تعاكس اتجاه بطاقاتك');
    expect(altFit(champ('Garen'), idOf("It's Critical"), [idOf('Phenomenal Evil'), idOf('Eureka')]).aheadNote).toBe('تعاكس نوع ضرر بطاقاتك');
    expect(altFit(champ('Nami'), idOf('Lich Brain'), []).ahead).toBeGreaterThan(0);
  });
  it('review 6 and the odd-builds study: what the texts and the games showed', () => {
    const critItems = (b: string[]) => b.filter((i) => (ALT_CRITPCT[i] ?? 0) > 0).length;
    expect(critItems(altBuild(champ('Yasuo'), [idOf("It's Critical")])!.items)).toBe(0);   // doubled, the card alone is 100
    expect(altBuild(champ('Nami'), [idOf('Upgrade Sheen')])!.items.some((i) => ALT_ITEMS[i].includes('spellblade'))).toBe(true);
    expect(altBuild(champ('Soraka'), [idOf('Critical Healing'), idOf('Tank It Or Leave It')])!.items).not.toContain('Infinity Edge');
    expect(altFit(champ('Soraka'), idOf('Fey Magic'), []).dead).toBe(true);   // only ultimate damage triggers it
    const dt = idOf('Double Tap');
    expect(altFit(champ('Nami'), idOf('Critical Rhythm'), [dt, dt]).fit).toBe(altFit(champ('Nami'), idOf('Critical Rhythm'), [dt]).fit);
    expect(altFit(champ('Thresh'), idOf('Echo Cast'), []).fit).toBeLessThan(altFit(champ('Soraka'), idOf('Group Hug'), []).fit);
    expect(altFit(champ('Vayne'), idOf('Terror'), [], 'W').dead).toBe(true);   // her W is never cast
    expect(altFit(champ('Malphite'), idOf('Dashing'), [idOf('Back To Basics')]).dead).toBe(true);   // only his ultimate dashes
    expect(altFit(champ('Malphite'), idOf('Dashing'), []).dead).toBe(false);
    // rule 8: the enemy moves the defence to their damage type and changes nothing else
    const magic = altBuild(champ('Malphite'), [], { tanks: 1, cc: 2, magic: 5 })!.items, plain = altBuild(champ('Malphite'))!.items;
    expect(plain).toContain('Thornmail'); expect(magic).not.toContain('Thornmail'); expect(magic).toContain("Mercury's Treads");
    // T791 (owner 2026-12-28 «لكل ايتم له فايده ضد العدو»): the core stays and one late item answers five magic damage dealers (before: nothing changed)
    expect(altBuild(champ('Garen'), [], { tanks: 1, cc: 2, magic: 5 })!.items.slice(0, 4)).toEqual(altBuild(champ('Garen'))!.items.slice(0, 4)); expect(altBuild(champ('Garen'), [], { tanks: 1, cc: 2, magic: 5 })!.items).toContain('Maw of Malmortius');
    // against tanks percent penetration replaces flat
    expect(altBuild(champ('Riven'))!.items).not.toContain('Black Cleaver');
    expect(altBuild(champ('Riven'), [], { tanks: 4, cc: 2, magic: 2 })!.items.some((i) => ['Black Cleaver', 'Terminus', "Serylda's Grudge", "Lord Dominik's Regards"].includes(i))).toBe(true);   // review 10: one percent-penetration item of the shop group
    // owner 12-19: a crit build carries Infinity Edge and Lord Dominik's Regards
    for (const n of ['Jinx', 'Draven', 'Graves', 'Caitlyn', 'Lucian']) expect(altBuild(champ(n))!.items).toEqual(expect.arrayContaining(['Infinity Edge', "Lord Dominik's Regards"]));
    // every champion's items: an AP multiplier on mages, crit only on AD builds, two damage items on non-tanks
    expect(altBuild(champ('Veigar'))!.items).toContain("Rabadon's Deathcap");
    expect(altBuild(champ('Teemo'))!.items).not.toContain('Phantom Dancer');
    expect(altBuild(champ('Zeri'))!.items).toContain('Infinity Edge');
    expect(altBuild(champ('Sona'))!.items).not.toContain("Rabadon's Deathcap");
    // a resist cut is not penetration: mages keep Shadowflame beside Cryptbloom and Bloodletter's Curse; no AP tear on an AD build
    { const z = altBuild(champ('Ziggs'))!.items; expect(z.filter((i) => ['Cryptbloom', "Bloodletter's Curse", 'Void Staff', 'Terminus'].includes(i)).length).toBe(1); expect(z.some((i) => ['Shadowflame', "Liandry's Torment"].includes(i))).toBe(true); }   // review 10: the shop sells one item of that group   // review 7: Liandry's prints 15 magic penetration, so it shares the two-penetration limit with Shadowflame
    expect(altBuild(champ('Ziggs'))!.items).not.toContain('Riftmaker');
    expect(altBuild(champ('Pantheon'), [idOf('Overflow')])!.items).not.toContain("Archangel's Staff");
    // a multiplier is never the first item
    for (const n of ['Ekko', 'Veigar', 'Samira', 'Jinx']) expect(["Rabadon's Deathcap", 'Infinity Edge']).not.toContain(altBuild(champ(n))!.items[0]);
    // owner 12-19, his Olaf game: an AD card counts on an AD attacker, healing from damage on a melee self-healer, and having mana alone earns nothing
    const of = (c: string, n = 'Olaf') => altFit(champ(n), idOf(c), []).fit;
    expect(of('Blunt Force')).toBeGreaterThan(of('Blunt Force', 'Malphite'));
    expect(of('Goredrink')).toBeGreaterThan(of('Goredrink', 'Lux'));
    expect(of('Overflow')).toBeLessThan(of('Flow of Spirit'));
    expect(of('Terror')).toBeGreaterThan(of('Terror', 'Malphite'));
    // «اخر اختيار حرفيا خرب قيمي»: Tickle Monster turns away the AD his abilities grow with
    expect(of('Tickle Monster')).toBeLessThan(of('Tickle Monster', 'Teemo') - 10);
    // «تنفع للي بيلعب اون هت»: on the on-hit road it keeps its value
    expect(altFit(champ('Olaf'), idOf('Tickle Monster'), [idOf('Juiced')]).fit).toBeGreaterThan(of('Tickle Monster') + 10);
    // «فكر بحالات اخرى»: every card that takes a stat away costs the champion who grows with it
    expect(of('Glass Cannon', 'Sion')).toBeLessThan(of('Glass Cannon', 'Zed'));
    expect(of('Big Shot', "Kog'Maw")).toBeLessThan(of('Big Shot', 'Draven'));
    expect(of('No Mana, No Problem', 'Ryze')).toBeLessThan(of('No Mana, No Problem', 'Lux'));
    expect(of('Heavy Is The Crown', 'Hecarim')).toBeLessThan(of('Heavy Is The Crown', 'Garen'));
    expect(of('Celestial Body', 'Jinx')).toBeLessThan(of('Celestial Body', 'Malphite'));
    // «مابي يجيني بلدات غلط»: a one-damage-type card is wasted on a champion who builds none of it
    expect(of('Phenomenal Evil', 'Fiora')).toBeLessThan(of('Phenomenal Evil', 'Lux') - 5);
    expect(of('Bouncing Bees', 'Gwen')).toBeLessThan(of('Bouncing Bees', 'Jax') - 5);
    // «بالتفكير المنطقي»: close-fight cards drop on long-range champions, tank-only cards on damage dealers
    expect(of('Lonely Warrior', 'Caitlyn')).toBeLessThan(of('Lonely Warrior', 'Garen'));
    expect(of('Tank Engine', 'Jinx')).toBeLessThan(of('Tank Engine', 'Malphite'));
    expect(of('Critical Healing', 'Darius')).toBeLessThan(of('Critical Healing', 'Soraka'));   // his heal is only for himself
    // «من فهمك»: Recoil throws a melee champion out of his fight; locking a strong ultimate costs more
    expect(of('Recoil', 'Zed')).toBeLessThan(of('Recoil', 'Veigar'));
    expect(of('Back To Basics', 'Orianna')).toBeLessThan(of('Back To Basics', 'Veigar'));
    expect(altFit(champ('Katarina'), idOf('Skilled Sniper'), []).dead).toBe(true);
    // items «من فهمك»: no crit where the kit has none, no penetration item first, no lethality on a crit carry
    expect(altBuild(champ('Lee Sin'))!.items).not.toContain('The Collector');
    expect(altBuild(champ('Lee Sin'))!.items).not.toContain('Infinity Edge');
    expect(altBuild(champ('Akali'))!.items[0]).not.toBe('Void Staff');
    expect(altBuild(champ('Jinx'))!.items).not.toContain('Hubris');
    // review 7 (texts only): locking R turns off a held ultimate card; a blink-only R leaves no dash; Shark Bait's control comes after death;
    // an immobilize passive needs an immobilize; one Spellblade; a ranged damage dealer takes no tank road from a card
    expect(altFit(champ('Syndra'), idOf('Back To Basics'), [idOf('Fey Magic'), idOf('Blue Barrier')]).fit).toBeLessThan(35);
    expect(altFit(champ('Kassadin'), idOf('Dashing'), [idOf('Back To Basics')]).dead).toBe(true);
    expect(altFit(champ('Alistar'), idOf('Shark Bait'), [idOf('Courage of the Colossus'), idOf('Soul Eater')]).fit).toBeLessThan(70);
    expect(altBuild(champ('Yuumi'))!.items).not.toContain('Imperial Mandate');
    const ez = altBuild(champ('Ezreal'), [idOf('Upgrade Sheen'), idOf('Jeweled Bracelet')])!.items;
    expect(ez.filter((i) => ['Trinity Force', 'Essence Reaver', 'Lich Bane', 'Iceborn Gauntlet'].includes(i)).length).toBeLessThanOrEqual(1);
    for (const i of ['Titanic Hydra', 'Sundered Sky', "Overlord's Bloodmail"]) expect(ez).not.toContain(i);
  });
  it('owner 12-20: the alternate build shows as built (Upgrade Collector keeps The Collector), crit builds fill crit to 100, casters skip attack items', () => {
    setAltTree(true);
    const olaf = AUGMENT_TREES['2'], held = [idOf('Soul Siphon'), idOf('Upgrade Collector')];
    const line = buildLine(olaf, held)!;
    const need = neededItems([{ ids: [held[0]], name: 'Soul Siphon' }, { ids: [held[1]], name: 'Upgrade Collector' }]);
    for (const bought of [[], ['Infinity Edge', 'Experimental Hexplate']]) {
      const shown = adaptItems(lineForOwned(olaf, line, bought).items, { damage: 'physical', frontline: true }, undefined, need, { champion: 2, held }, ADAPT_FLEX.slots, bought);
      expect(shown.items).toContain('The Collector');
      for (const b of bought) expect(shown.items).toContain(b);
      expect(shown.items.filter((i) => !line.items.includes(i)).every((i) => bought.includes(i))).toBe(true);   // no measured swap
    }
    const crit = (items: string[]) => items.reduce((s, i) => s + (ALT_CRITPCT[i] ?? 0), 0);
    for (const c of ['Olaf', 'Xin Zhao', 'Kayle', 'Sion']) expect(25 + crit(altBuild(champ(c), [idOf('Soul Siphon')])!.items)).toBeGreaterThanOrEqual(100);
    for (const c of ['Veigar', 'Brand']) for (const i of ['Trinity Force', "Berserker's Greaves", 'Phantom Dancer', 'Lich Bane']) expect(altBuild(champ(c), [idOf('Critical Rhythm')])!.items).not.toContain(i);
    // review 7: a card's item-only trigger is bought (Ice Cold needs a slow); ultimate items drop when the ultimate is locked; ability and on-hit crit cards keep a caster magic
    expect(altBuild(champ('Lucian'), [idOf('Ice Cold'), idOf('Critical Rhythm')])!.items.some((i) => ALT_ITEMS[i]?.includes('slow'))).toBe(true);
    expect(altBuild(champ("Kha'Zix"), [idOf('Infinite Recursion'), idOf('Back To Basics')])!.items).not.toContain('Axiom Arc');
    for (const c of ['Azir', 'Diana', 'Gwen']) expect(altBuild(champ(c), [idOf('Jeweled Bracelet'), idOf('Double Tap')])!.items).toContain("Nashor's Tooth");
    // review 7: crit counted as the kit counts it (It's Critical on Yasuo at 100% gives nothing); ultimate-bonus cards may sit on the ultimate; terrain only where made; passives are never cast
    expect(altFit(champ('Yasuo'), idOf("It's Critical"), [idOf('Double Tap'), idOf('Critical Rhythm')]).fit).toBeLessThan(altFit(champ('Jinx'), idOf("It's Critical"), [idOf('Double Tap'), idOf('Critical Rhythm')]).fit - 30);
    expect(altFit(champ('Jarvan IV'), idOf("Terrain'd")).dead).toBe(false);
    expect(altFit(champ('Lee Sin'), idOf('Chain Reaction'), [idOf('Back To Basics')]).dead).toBe(true);
    for (const c of ['Kayn', 'Graves']) expect(altFit(champ(c), idOf("Terrain'd")).dead).toBe(true);
    expect(altFit(champ('Teemo'), idOf('Flow of Spirit'), [], 'E').dead).toBe(true);
    expect(altFit(champ('Vi'), idOf('Reload'), [], 'W').dead).toBe(true);
    // owner 12-20 games: a damage champion with a damage card keeps his damage (Yasuo), a mana-scaling kit keeps a mana item (Ryze), a fixed attack speed skips on-hit items (Jhin)
    const yas = altBuild(champ('Yasuo'), [idOf('The Boom and the Bass'), idOf('Mad Scientist'), idOf('BEES!!!'), idOf("Outlaw's Grit")])!.items;
    expect(yas.filter((i) => ['Heartsteel', 'Warmog\'s Armor', "Jak'Sho, The Protean", "Overlord's Bloodmail", 'Thornmail'].includes(i)).length).toBeLessThanOrEqual(2);
    expect(altBuild(champ('Ryze'), [idOf('Double Time'), idOf('Forged By The Master'), idOf('Skilled Sniper'), idOf('Purist - Caster')])!.items.some((i) => ALT_ITEMS[i]?.includes('mana'))).toBe(true);
    expect(altBuild(champ('Jhin'), [idOf('Big Shot'), idOf('Vulnerability'), idOf('Juiced')])!.items).not.toContain('Blade of The Ruined King');
    expect(altBuild(champ('Nocturne'), [idOf('Tap Dancer'), idOf('Scopiest Weapons'), idOf("Dawnbringer's Resolve"), idOf('The Boom and the Bass')])!.items[0]).not.toBe('Heartsteel');
    // review 8 (creators' reasons, checked on the texts): a melee-making card drops ranged-only items, abilities that apply on-hit keep on-hit items, a heal-or-shield trigger is bought, polymorph is no immobilize, burns feed Vulnerability, 'spines' is no spin
    expect(altBuild(champ('Jinx'), [idOf('Draw Your Sword'), idOf('Double Tap')])!.items).not.toContain("Runaan's Hurricane");
    expect(altBuild(champ('Heimerdinger'), [idOf('Ethereal Weapon')])!.items.some((i) => ALT_ITEMS[i]?.includes('onhit'))).toBe(true);
    expect(altBuild(champ('Miss Fortune'), [idOf('Enchanting Butterflies')])!.items.some((i) => ['heal_ally', 'shield_ally'].some((x) => ALT_ITEMS[i]?.includes(x)))).toBe(true);
    expect(altFit(champ('Lissandra'), idOf('Cruelty'), [idOf('Fey Magic')]).fit).toBeLessThanOrEqual(altFit(champ('Lissandra'), idOf('Cruelty'), []).fit);
    expect(altFit(champ('Zyra'), idOf('Spin To Win'), []).dead).toBe(true);
    // review 8 batch 2: a converter makes the other damage stat his (escAPADe), item mana is bought for No Mana, No Problem, enemy healers take the healing-cut penetration piece
    expect(altFit(champ('Draven'), idOf('Witchful Thinking'), [idOf('escAPADe')]).fit).toBeGreaterThan(altFit(champ('Draven'), idOf('Witchful Thinking'), []).fit);
    expect(altBuild(champ('Kennen'), [idOf('No Mana, No Problem')])!.items.some((i) => ALT_ITEMS[i]?.includes('mana'))).toBe(true);
    expect(altBuild(champ('Graves'), [], { tanks: 0, cc: 0, healers: 3 })!.items).toContain('Mortal Reminder');
    expect(altBuild(champ('Graves'), [], { tanks: 0, cc: 0, healers: 0 })!.items).not.toContain('Mortal Reminder');
    // review 8 batch 3: BEES!!! hurts over time and its bees apply on-hit; Ethereal Weapon makes on-hit from abilities (Mystic Punch)
    expect(altLinkPoints(idOf('Vulnerability'), idOf('BEES!!!'))).toBeGreaterThan(0);
    expect(altLinkPoints(idOf('Ethereal Weapon'), idOf('Mystic Punch'))).toBeGreaterThan(0);
    // augment damage (Marksmage, Dual Wield) is what Forged By The Master raises
    expect(altLinkPoints(idOf('Forged By The Master'), idOf('Marksmage'))).toBeGreaterThan(0);
    expect(altLinkPoints(idOf('Mystic Punch'), idOf('The Boom and the Bass'))).toBeGreaterThan(0);
    expect(altLinkPoints(idOf('Overflow'), idOf('Spirit Bomb'))).toBeGreaterThan(0);
    // review 9 (texts): a teleport feeds Shadow Runner, not Swift and Safe (dash or blink only); Typhoon's extra hit and Shark Bait's slow count
    expect(altLinkPoints(idOf('Shadow Runner'), idOf('Empyrean Promise'))).toBeGreaterThan(0);
    expect(altLinkPoints(idOf('Swift and Safe'), idOf('Empyrean Promise'))).toBe(0);
    expect(altLinkPoints(idOf('Forged By The Master'), idOf('Typhoon'))).toBeGreaterThan(0);
    expect(altLinkPoints(idOf('Ice Cold'), idOf('Shark Bait'))).toBeGreaterThan(0);
    // review 11 (kit texts and the wiki list of spinning abilities): Darius Q spins; Sion E knocks back only minions; Jarvan IV has no permanent stack
    expect(altFit(champ('Darius'), idOf('Spin To Win'), []).dead).toBeFalsy();
    expect(altFit(champ('Sion'), idOf('Chain Reaction'), []).dead).toBe(true);
    expect(altFit(champ('Jarvan IV'), idOf('Stackosaurus Rex'), []).dead).toBe(true);
    // review 12 (link texts): two cards that only apply on-hit effects do not feed each other; an applier feeds an on-hit effect; a summoner dash does not feed Dashing; a locked ultimate kills Final Form
    expect(altLinkPoints(idOf('Double Tap'), idOf('Typhoon'))).toBeLessThan(altLinkPoints(idOf('Double Tap'), idOf('Mystic Punch')));
    expect(altLinkPoints(idOf('Dashing'), idOf('Totentanz'))).toBe(0);
    expect(altLinkPoints(idOf('Swift and Safe'), idOf('Recoil'))).toBeGreaterThan(0);
    expect(altLinkPoints(idOf('Back To Basics'), idOf('Final Form'))).toBeLessThanOrEqual(-5);
    // review 12: a converter turns what another card gives into its own stat (Big Shot + Deft); Glass Cannon takes only 30% of health
    expect(altLinkPoints(idOf('Big Shot'), idOf('Deft'))).toBeGreaterThan(0);
    expect(altLinkPoints(idOf('Glass Cannon'), idOf('Soul Eater'))).toBeGreaterThan(-2);
    // review 13: a dash card still counts little when his only dash is the ultimate (Malphite), now that summoner dashes are an alternative; Veigar's ultimate grows with missing health
    expect(altFit(champ('Malphite'), idOf("Outlaw's Grit"), []).fit).toBeLessThan(altFit(champ('Ezreal'), idOf("Outlaw's Grit"), []).fit);
    expect(altFit(champ('Veigar'), idOf('Back To Basics'), []).fit).toBeLessThan(68);
    // an ultimate that only empowers him (Olaf, Dr. Mundo) is his power spike, not a weak ultimate to lock away
    expect(altFit(champ('Olaf'), idOf('Back To Basics'), []).fit).toBeLessThan(70);
    expect(altFit(champ('Dr. Mundo'), idOf('Back To Basics'), []).fit).toBeLessThan(70);
    // a card for allies makes no enchanter of Garen (he keeps damage items); a tank with no damage card keeps two defence items (Blitzcrank)
    const dmgOf = (b: ReturnType<typeof altBuild>) => b!.items.filter((x) => ALT_ITEMS[x]?.includes('ad')).length;
    expect(dmgOf(altBuild(champ('Garen'), [idOf('Protein Shake')]))).toBeGreaterThanOrEqual(2);
    const defOf = (b: ReturnType<typeof altBuild>) => b!.items.filter((x) => ['armor', 'mr', 'hp'].some((k) => ALT_ITEMS[x]?.includes(k)) && !ALT_ITEMS[x]?.includes('boots')).length;
    expect(defOf(altBuild(champ('Blitzcrank'), [idOf('Blue Barrier')]))).toBeGreaterThanOrEqual(2);
    // texts: Jeweled Gauntlet and Vulnerability roll one crit on the same hit; the crown takes only 5% speed in combat; No Mana takes only item mana
    expect(altLinkPoints(idOf('Jeweled Gauntlet'), idOf('Vulnerability'))).toBeLessThan(altLinkPoints(idOf('Jeweled Gauntlet'), idOf('Twin Fire')));
    expect(altLinkPoints(idOf('Heavy Is The Crown'), idOf('Tap Dancer'))).toBeGreaterThan(-2);
    expect(altLinkPoints(idOf('No Mana, No Problem'), idOf('Fruitify'))).toBeGreaterThan(-2);
    // a card with a minute-long cooldown in its own text (Salvation, 90s) supplies what it does once a fight
    expect(altLinkPoints(idOf('Salvation'), idOf('Enchanting Butterflies'))).toBeLessThan(altLinkPoints(idOf('Empyrean Promise'), idOf('Enchanting Butterflies')) - 2);
    // review 10: never two items of one shop group (game files), except items a card hands over together
    for (const n of ['Ahri', 'Lux', 'Ziggs', 'Ezreal', 'Master Yi', 'Darius', 'Katarina']) { const it = altBuild(champ(n))!.items; for (const g of ITEM_GROUPS) expect(it.filter((i) => g.includes(i)).length).toBeLessThanOrEqual(1); }
    // sweep 12-21: one Spellblade only (Ryze mana item), one card against his role does not turn the whole build
    for (const c of ['Reload', 'Ethereal Weapon']) expect(altBuild(champ('Ryze'), [idOf(c)])!.items.filter((i) => ALT_ITEMS[i]?.includes('spellblade')).length).toBeLessThanOrEqual(1);
    expect(altBuild(champ('Dr. Mundo'), [idOf('Double Tap')])!.items.filter((i) => ['hp', 'armor', 'mr'].some((x) => ALT_ITEMS[i]?.includes(x))).length).toBeGreaterThanOrEqual(2);
    expect(altBuild(champ('Evelynn'), [idOf('Armored Impact')])!.items.some((i) => ALT_ITEMS[i]?.includes('ap'))).toBe(true);
    expect(altFit(champ('Olaf'), idOf('Tickle Monster'), [idOf('Terror'), idOf('Flow of Spirit'), idOf('Lonely Warrior')]).fit).toBeLessThan(altFit(champ('Olaf'), idOf('Critical Rhythm'), [idOf('Terror'), idOf('Flow of Spirit'), idOf('Lonely Warrior')]).fit);
  });
});
describe('the merged tree (owner 2026-12-22 «ايوه تركب»)', () => {
  it('names a link the alternate tree reads from the texts', () => {
    const row = fitOffer(AUGMENT_TREES[String(champ('Garen'))], [idOf('Protein Shake')], [idOf('Goliath')])[0];
    expect(row.because).toContain('يتركب مع Goliath.');
    expect(row.because.filter((w) => w.startsWith('يتركب مع')).length).toBe(1);
  });
  it('counts a link read from the texts in the number (owner 12-22: Typhoon goes with Double Tap on Jinx)', () => {
    const jt = AUGMENT_TREES[String(champ('Jinx'))], row = fitOffer(jt, [idOf('Double Tap')], [idOf('Typhoon')])[0];
    const text = row.parts.find((x) => x.t.includes('نصوص البطاقات'));
    expect(text?.n).toBeGreaterThan(0);
    expect(row.because).toContain('يتركب مع Typhoon.');
    // a pair the main tree already links or rows is not counted twice (Garen: Tank Engine with Goliath)
    const g = fitOffer(AUGMENT_TREES[String(champ('Garen'))], [idOf('Tank Engine')], [idOf('Goliath')])[0];
    expect(g.parts.some((x) => x.t.includes('نصوص البطاقات'))).toBe(false);
  });
  it('a link read from the texts adds at most the ceiling, a conflict keeps its size (T548, owner 12-22 «ايوه ركّبه»)', () => {
    const jt = AUGMENT_TREES[String(champ('Jinx'))], text = (card: string, held: string) => fitOffer(jt, [idOf(card)], [idOf(held)])[0].parts.find((x) => x.t.includes('نصوص البطاقات'))?.n;
    expect(altFit(champ('Jinx'), idOf('Mystic Punch'), [idOf('Juiced')]).link).toBeGreaterThan(TEXT_LINK_CAP);
    expect(text('Mystic Punch', 'Juiced')).toBe(TEXT_LINK_CAP);
    expect(text('Double Tap', 'Typhoon')).toBe(6);
    expect(text('Heavy Hitter', 'Recoil')).toBeLessThan(-TEXT_LINK_CAP);
  });
});
