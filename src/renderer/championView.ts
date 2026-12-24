import type { ChampionPage, ItemChoice, Matchup, PageMode, RatedAugment, RuneRow, RuneTree } from '../app/championPage.js';
import type { Position } from '../stats/opgg.js';
import type { AugmentText, Rarity } from '../texts/augments.js';
import type { ItemEntry } from '../app/itemList.js';
import { adviceNodes, AI_HINT, AI_LOADING, EXPERIMENTAL_TITLE, experimentalHint, WHY_AR } from './aiAdvice.js';
import { pickPanel } from './pickPanel.js';
import type { NamedText } from '../texts/champions.js';
import { AUGMENT_MISSING, augmentChip, augmentTags } from './augmentsView.js';
import type { LcuState } from '../lcu/state.js';
import { applyLines, fitBar, pills, champLink, detailPanel, el, getFlashKey, icon, pageSignal, isError, lcuNow, nameEl, pct, searchBox, shownName, stackInput, stagger, withTooltip, type Describable } from './dom.js';
import { FIT_POINTS, fitOf, gradesFor, offeredTo, outsidePoints, playedOnly } from './fit.js';
import { filterAugments } from './search.js';
import { placeFlash } from '../lcu/apply.js';
import { AUGMENT_TREES } from '../ai/augmentTreesData.js';
import { adaptItems, altLine, routeAlt, buildLine, buildName, buildWhy, fitRaw, lineTitle, neededItems, popularOther, ADAPT_FLEX } from '../app/augmentTree.js';
import { buildRow, mergeNotes } from './questSlots.js';
import { buyOrder } from '../app/buyOrder.js';
import { AUGMENT_TAGS } from '../ai/augmentTags.js';
import { AUGMENT_WINS } from '../ai/augmentWinsData.js';
import { CHAMPION_KITS } from '../ai/championKits.js';

const MODES: [PageMode, string][] = [
  ['ranked', 'Ranked'], ['flex', 'Flex'], ['aram', 'ARAM'], ['mayhem', 'ARAM Mayhem'],
  ['arena', 'Arena'], ['urf', 'URF'], ['nexus', 'Nexus Blitz'],
];
/** Modes OP.GG gives no build for (Arena: no data; URF and Nexus Blitz: its tool rejects every position). */
const NO_BUILD: Partial<Record<PageMode, string>> = {
  arena: 'لا تتوفر بناءات لطور Arena. أوصاف تعزيزات Arena في تبويب التعزيزات.',
  urf: 'لا يتوفر بناء URF حالياً.',
  nexus: 'لا يتوفر بناء Nexus Blitz حالياً.',
};
const POSITIONS: [Position, string][] = [['top', 'Top'], ['jungle', 'Jungle'], ['mid', 'Mid'], ['adc', 'ADC'], ['support', 'Support']];
const AUGMENT_GROUPS: [Rarity, string][] = [['prismatic', 'أفضل التعزيزات الموشورية'], ['gold', 'أفضل التعزيزات الذهبية'], ['silver', 'أفضل التعزيزات الفضية'], ['event', 'تعزيزات خاصة']];

export async function championView(root: HTMLElement, alive: () => boolean, id: number, mode: PageMode, position: Position | 'auto') {
  const status = el('p', 'status loading', 'جاري التحميل…');
  root.replaceChildren(status);
  const reply = await window.lolh.championPage(id, mode, position);
  if (!alive()) return;
  status.classList.remove('loading');
  if (isError(reply)) {
    status.textContent = `تعذّر فتح صفحة البطل: ${reply.error}`;
    return;
  }
  root.replaceChildren(pickPanel(), ...renderPage(reply));
}

/** "تطبيق في العميل": writes this page's runes, item set and (in champ select) summoner spells into the client. */
function applyControl(p: ChampionPage): HTMLElement {
  const box = el('div', 'apply');
  if (!p.runes && !p.starter && !p.core) return box; // nothing to write for this mode
  const btn = el('button', 'pill apply-btn', 'تطبيق في العميل');
  btn.type = 'button';
  const note = el('div', 'apply-note');
  const refresh = (s: LcuState | undefined) => {
    btn.disabled = !s || s.phase === 'Disconnected';
    btn.title = btn.disabled ? 'افتح عميل اللعبة أولاً' : 'يكتب صفحة رونز وقائمة أيتمات في العميل، وتعاويذ المستدعي أثناء شاشة الاختيار';
  };
  refresh(lcuNow());
  const onLcu = (e: Event) => (btn.isConnected ? refresh((e as CustomEvent<LcuState>).detail) : document.removeEventListener('lcu', onLcu));
  document.addEventListener('lcu', onLcu, { signal: pageSignal() });
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    note.textContent = 'جاري التطبيق…';
    const r = await window.lolh.applyToClient(p.champion.id, p.mode, p.position ?? 'mid', getFlashKey());
    refresh(lcuNow());
    if (isError(r)) {
      note.textContent = `✗ ${r.error}`;
      return;
    }
    const lines = applyLines(r);
    note.replaceChildren(...(lines.length ? lines.map((l) => el('div', l.ok ? 'ok' : 'bad', l.text)) : [el('div', 'bad', 'لا يوجد ما يُطبَّق.')]));
  });
  box.append(btn, note);
  return box;
}

const MAX_PICKS = 6;

/** Mayhem's played augments for this champion, best first with their letters, as F7 scores them before anything is marked. */
async function rankAugments(championId: number, site: RatedAugment[]): Promise<{ list: AugmentText[]; grades: Map<number, string>; wins: Map<number, number> } | null> {
  const [r, e, o] = await Promise.all([window.lolh.getAugments(), window.lolh.augmentEffects(), window.lolh.openAugments(championId)]);
  if (isError(r) || isError(e)) return null;
  const open = new Map(isError(o) ? [] : o.map((x) => [x.id, x.points]));
  const wins = new Map(isError(o) ? [] : o.flatMap((x) => (x.win === undefined ? [] : [[x.id, x.win]])));
  const effects = new Map(e.map((x) => [x.id, x.points]));
  const tiers = new Map(site.map((a) => [a.id, a.tierLabel]));
  const score = (a: AugmentText) => (effects.get(a.id) ?? 0) + outsidePoints(open.get(a.id), tiers.get(a.id)) + FIT_POINTS * (fitOf(championId, a.ids)?.score ?? 0);
  // The owner's rule 1 (2026-11-05): the best augment for the champion by its win rate with him (2,425+ games each on the Chinese server);
  // augments it has no rate for come after, in F7's order.
  const rank = (a: AugmentText) => { const w = wins.get(a.id); return w === undefined ? score(a) : 1e6 + w; };
  const list = offeredTo(playedOnly(r.augments.filter((a) => a.modes.includes('mayhem')), effects), championId).sort((x, y) => rank(y) - rank(x));
  return { list, grades: gradesFor(list, rank), wins };
}

/** Mayhem without a game: pick any augments and see the engine's build at once; Gemini's opinion on demand. */
function aiPanel(p: ChampionPage, iconOf: (x: Describable) => HTMLElement, ranking: ReturnType<typeof rankAugments>): HTMLElement {
  const s = el('section', 'panel');
  s.append(el('h2', '', 'جرّب بطاقاتك'), el('p', 'hint', `اختر حتى ${MAX_PICKS} تعزيزات كأنك أخذتها في المباراة: يتغير رقم التوافق لكل تعزيز والبناء فوراً، بلا دخول للعبة.`));
  const search = searchBox('ابحث عن تعزيز');
  // Owner 2026-11-27: a simulator like lol.ps: filter by rarity and by kind, every card with its fit to what is picked, best first.
  let rarity = 'all', kind = 'all', limit = 30;
  const KINDS: [string, string][] = [['all', 'كل الأنواع'], ['ap', 'AP'], ['ad', 'AD'], ['crit', 'ضربة حرجة'], ['attackspeed', 'سرعة هجوم'], ['onhit', 'عند الضرب'], ['haste', 'تسريع'], ['tank', 'تحمّل'], ['heal', 'علاج ودرع'], ['ult', 'الألتي'], ['other', 'أخرى']];
  const tagsOf = (a: AugmentText) => [a.id, ...((a as { ids?: number[] }).ids ?? [])].flatMap((id) => AUGMENT_TAGS[id]?.tags ?? []);
  const isKind = (a: AugmentText) => {
    if (kind === 'all') return true;
    const t = tagsOf(a);
    if (kind === 'heal') return t.includes('heal_shield');
    if (kind === 'ult') return t.some((x) => x === 'ult_focus' || x === 'ult_locked');
    if (kind === 'other') return !t.some((x) => x.startsWith('style:') || x === 'heal_shield' || x === 'ult_focus' || x === 'ult_locked');
    return t.includes(`style:${kind}`);
  };
  const filters = el('div');
  filters.append(
    pills('الندرة', [['all', 'كل الندرات'], ['silver', 'فضي'], ['gold', 'ذهبي'], ['prismatic', 'منشوري']], rarity, (v) => { rarity = v; limit = 30; drawList(); }),
    pills('النوع', KINDS, kind, (v) => { kind = v; limit = 30; drawList(); }),
  );
  const chosenEl = el('div', 'grid');
  const listEl = el('div', 'grid');
  const box = el('div', 'ov-ai');
  const engineEl = el('div', 'ov-adapted');
  const engineTitle = el('h3', 'sub-title', 'البناء المحسوب لتعزيزاتك');
  engineTitle.hidden = true;
  let engineRun = 0;
  // His stacks when his abilities grow with them (Nasus, Smolder…): empty is the engine's estimate.
  let stacks: number | undefined;
  const stackBox = el('div');
  void window.lolh.stackBase(p.champion.id).then((x) => { if (!isError(x) && x !== null) stackBox.replaceChildren(stackInput(x, stacks, (n) => { stacks = n; void refreshEngine(); })); });
  const picked = new Map<number, AugmentText>();
  // The site's list until our own ranking loads.
  let all: AugmentText[] = p.augments;
  let items: ItemEntry[] = [];
  let run = 0;
  // Owner 2026-11-27: the tree's build first (the line his picks point to, else the tree's first line); the engine's build folds under it.
  const tree = AUGMENT_TREES[String(p.champion.id)];
  const treeEl = el('div');
  let shop: ItemEntry[] | undefined;
  async function drawTree() {
    const line = tree && buildLine(tree, [...picked.keys()]);
    if (!line) return void treeEl.replaceChildren();
    if (!shop) { const l = await window.lolh.listItems('mayhem'); shop = isError(l) ? [] : l.list; }
    const kit = CHAMPION_KITS.find((k) => k.id === p.champion.id);
    const need = neededItems([...picked.values()].map((a) => ({ ids: [a.id, ...((a as { ids?: number[] }).ids ?? [])], name: shownName(a) })));
    const built = adaptItems(line.items, { damage: kit?.damage ?? 'mixed', frontline: !!kit?.traits.includes('frontline') }, undefined, need, { champion: p.champion.id, held: [...picked.keys()] }, ADAPT_FLEX.slots);
    const swaps = built.swaps, row = el('div', 'icons');
    // T429: the owner's buy order on the shown items only (the adapt above keeps the tree order as its priority)
    const order = (xs: string[]) => buyOrder(xs, p.champion.id, [...picked.keys()]);
    const iconFor = (n: string) => { const it = shop!.find((i) => i.enName === n); return it ? iconOf(it) : el('span', 'missing', n); };
    buildRow(row, built, order, iconFor); // T481: a merging quest's items in one frame, then the slots it frees
    // Owner 2026-11-27 «1، بلد بديل»: a second build that really differs, under the main one.
    // T349: the line most players build takes the second slot when it differs from the strong line; else the old alternative.
    const ralt = routeAlt(tree, [...picked.keys()], line); // T459: the route the cards point to, weaker than the main switch
    const popular = popularOther(tree, [...picked.keys()], line), usePopular = !ralt && !!popular; // T420: only when it really differs
    const alt = ralt ?? (usePopular ? popular : altLine(tree, [...picked.keys()]));
    const altRow = el('div', 'icons');
    const altBuilt = alt && adaptItems(alt.items, { damage: kit?.damage ?? 'mixed', frontline: !!kit?.traits.includes('frontline') }, undefined, need, { champion: p.champion.id, held: [...picked.keys()] }, ADAPT_FLEX.slots);
    if (altBuilt) buildRow(altRow, altBuilt, order, iconFor);
    treeEl.replaceChildren(el('h3', 'sub-title', `${lineTitle(tree, [...picked.keys()])}: ${buildName(line.name, built.items)}`), el('p', 'hint', buildWhy(line, built.items, tree, [...picked.keys()])), row, ...mergeNotes(built).map((t) => el('p', 'hint q-note', t)), ...swaps.map((s) => el('p', 'hint', `${s.opt ? 'اختياري: ' : ''}${s.why} ${s.in} بدل ${s.out}.`)),
      ...(alt ? [el('h3', 'sub-title', `${usePopular ? 'ما يبنيه أغلب اللاعبين' : 'بلد بديل'}: ${buildName(alt.name, altBuilt!.items)}`), el('p', 'hint', buildWhy(alt, altBuilt!.items, tree, [...picked.keys()])), altRow] : []));
  }

  const toggle = (a: AugmentText) => {
    if (picked.has(a.id)) picked.delete(a.id);
    else if (picked.size < MAX_PICKS) picked.set(a.id, a);
    run++; // an answer still on its way is for the old picks
    draw();
    if (!tree) void refreshEngine();
    void drawTree();
  };
  async function refreshEngine() {
    const id = ++engineRun;
    engineTitle.hidden = !picked.size;
    if (!picked.size) return void engineEl.replaceChildren();
    const [r, x] = await Promise.all([window.lolh.engineBuild(p.champion.id, [...picked.keys()], undefined, undefined, undefined, stacks), window.lolh.experimentalBuild(p.champion.id, [...picked.keys()])]);
    if (id !== engineRun || isError(r)) return;
    const experimental = !isError(x) && x;
    const row2 = el('div', 'icons');
    if (experimental) row2.append(...experimental.items.map((item) => iconOf(item)));
    engineEl.replaceChildren(
      ...r.map(({ item, why }) => {
        const row = el('div', 'ov-adapted-row');
        const txt = el('div', 'ov-name');
        txt.append(el('b', '', shownName(item)), el('small', '', why.map((w) => WHY_AR[w] ?? w).join(' · ')));
        row.append(iconOf(item), txt);
        return row;
      }),
      ...(experimental ? [el('h3', 'sub-title', EXPERIMENTAL_TITLE), el('p', 'hint', experimentalHint(experimental)), row2] : []),
    );
  }
  const drawList = () => {
    chosenEl.replaceChildren(...[...picked.values()].map((a) => augmentChip(a, true, () => toggle(a))));
    const held = [...picked.keys()];
    const pool = filterAugments(all, search.input.value, rarity).filter((a) => !picked.has(a.id) && isKind(a));
    // T340: the order uses the unclamped fit; the bar shows it clamped to 0-100.
    // T503: with cards picked, the bar also carries the faint mark of the fit before them, as in the game window.
    const fit = new Map(pool.map((a) => [a.id, tree ? fitRaw(tree, a.id, held) : 0]));
    const found = tree ? [...pool].sort((x, y) => fit.get(y.id)! - fit.get(x.id)!) : pool;
    const shown = found.slice(0, limit).map((a) => { const c = augmentChip(a, false, () => toggle(a)); if (tree) c.append(fitBar(Math.max(0, Math.min(100, fit.get(a.id)!)), held.length ? Math.max(0, Math.min(100, fitRaw(tree, a.id, []))) : undefined)); return c; });
    const more = el('button', 'pill', `عرض المزيد (${found.length - limit})`);
    more.type = 'button';
    more.addEventListener('click', () => { limit += 30; drawList(); });
    listEl.replaceChildren(...(found.length ? [...shown, ...(found.length > limit ? [more] : [])] : [el('p', 'missing', 'لا يوجد تعزيز بهذا البحث.')]));
  };
  const draw = () => {
    drawList();
    const go = el('button', 'pill', 'اقترح البناء بالذكاء الاصطناعي');
    go.type = 'button';
    go.disabled = !picked.size;
    go.addEventListener('click', ask);
    box.replaceChildren(go, el('p', 'hint', AI_HINT));
  };
  async function ask() {
    const id = ++run;
    box.replaceChildren(el('p', 'hint', AI_LOADING));
    const [r, listed] = await Promise.all([window.lolh.aiBuild(p.champion.id, [...picked.keys()]), items.length ? null : window.lolh.listItems('mayhem')]);
    if (listed && !isError(listed)) items = listed.list;
    if (id !== run || !box.isConnected) return; // the picks changed or the page closed meanwhile
    if (isError(r)) return void box.replaceChildren(el('p', 'missing', r.error));
    box.replaceChildren(...adviceNodes(r, (i) => items.find((x) => x.id === i), iconOf));
  }

  search.input.addEventListener('input', drawList); // typing keeps the answer on screen
  void ranking.then((r) => {
    if (!r) return;
    all = r.list;
    drawList();
  });
  draw();
  void drawTree();
  let engineBox: HTMLElement[] = [engineTitle, stackBox, engineEl];
  if (tree) engineBox = []; // owner 2026-11-27: only the tree shows
  s.append(el('h3', 'sub-title', 'تعزيزاتك'), chosenEl, search.node, filters, listEl, treeEl, ...engineBox, ...(tree ? [] : [box]));
  return s;
}

function renderPage(p: ChampionPage): HTMLElement[] {
  const detail = detailPanel();
  const pickable = (x: Describable, node: HTMLElement, extra: Parameters<typeof detail.show>[1] = {}) => {
    node.classList.add('pickable');
    node.addEventListener('click', () => detail.show(x, extra));
    return withTooltip(node, x, { tags: extra.tags ? () => extra.tags! : undefined, className: extra.className, missing: extra.missing });
  };
  const iconButton = (x: NamedText | Describable, className = 'ic') => {
    const b = el('button', className);
    b.type = 'button';
    b.append(icon(x.iconUrl));
    return pickable(x, b);
  };

  // Header: portrait, name, ability icons (like the build pages on stat sites).
  const c = p.champion;
  const head = el('header', 'champ-head');
  const portrait = icon(c.portraitUrl, 'portrait');
  const info = el('div');
  const title = el('h1');
  title.append(nameEl('span', c), el('span', 'accent', ` · بناء ${MODES.find(([m]) => m === p.mode)![1]}`));
  const abilities = el('div', 'abilities');
  for (const a of c.abilities) {
    const b = iconButton(a, 'ability');
    b.append(el('b', '', a.key));
    abilities.append(b);
  }
  info.append(title, el('div', 'en', c.title), abilities);
  head.append(portrait, info, applyControl(p));

  // Mode tabs + position pills.
  const tabs = el('nav', 'tabs mode-tabs');
  for (const [m, label] of MODES) {
    const a = el('a', m === p.mode ? 'active' : '', label);
    a.href = `#/champion/${c.id}/${m}/${p.position ?? 'mid'}`;
    tabs.append(a);
  }
  const top: HTMLElement[] = [head, tabs];
  if (p.mode === 'ranked' || p.mode === 'flex') {
    const pos = el('nav', 'pills');
    for (const [value, label] of POSITIONS) {
      const a = el('a', `pill${value === p.position ? ' active' : ''}`, label);
      a.href = `#/champion/${c.id}/${p.mode}/${value}`;
      pos.append(a);
    }
    top.push(pos);
  }

  const notes: string[] = [];
  if (p.stats) {
    notes.push(`نسبة الفوز ${pct(p.stats.winRate)}`, `نسبة الاختيار ${pct(p.stats.pickRate)}`);
    if (p.stats.banRate !== null) notes.push(`نسبة الحظر ${pct(p.stats.banRate)}`);
    notes.push(`${p.stats.games.toLocaleString('en')} مباراة`);
  }
  if (p.mode === 'mayhem') notes.push(p.siteBuild ? 'الأيتمات والقدرات من مباريات Mayhem، والرونز والتعاويذ من ARAM' : 'البناء نفسه بناء ARAM');
  if (p.stale) notes.push('بيانات محفوظة (تعذّر التحديث)');
  if (p.fetchedAt) notes.push(`آخر تحديث ${new Date(p.fetchedAt).toLocaleString('ar-EG-u-nu-latn', { dateStyle: 'short', timeStyle: 'short' })}`);
  top.push(el('p', 'status', notes.join(' · ')));
  if (p.buildError) top.push(el('p', 'status error', 'تعذّر تحميل البناء الآن. حاول لاحقاً.'));
  const noBuild = NO_BUILD[p.mode];
  if (noBuild) {
    const note = el('p', 'panel note', noBuild);
    if (p.mode === 'arena') {
      const link = el('a', 'link', ' افتح تعزيزات Arena ←');
      link.href = '#/augments/arena';
      note.append(link);
    }
    top.push(note);
  }

  const body: HTMLElement[] = [];

  // Mayhem augments in the stats site's recommended order for this champion, grouped by rarity.
  if (p.mode === 'mayhem') {
    const section = el('section', 'panel');
    section.append(el('h2', '', `أفضل تعزيزات Mayhem لـ ${shownName(c)}`));
    if (!p.augments.length) section.append(el('p', 'missing', 'لا تتوفر تقييمات تعزيزات لهذا البطل حالياً.'));
    const showAll = el('button', 'more', 'عرض كل التعزيزات');
    showAll.type = 'button';
    const groups = el('div');
    const tree = AUGMENT_TREES[String(c.id)];
    // T524: the same number F7 shows with no card held (it read the written score alone: Hand of Baron 60 here, 80 in F7)
    const fitMemo = new Map<number, number>();
    const treeBase = (a: AugmentText) => { let v = fitMemo.get(a.id); if (v === undefined) fitMemo.set(a.id, v = tree ? fitRaw(tree, a.id, []) : 50); return v; };
    // The site's ranking until ours loads, or if it can't: then the label says whose it is.
    let ours: Awaited<ReturnType<typeof rankAugments>> = null;
    const renderGroups = (limit: number) =>
      groups.replaceChildren(
        ...AUGMENT_GROUPS.flatMap(([rarity, label]) => {
          const pool: AugmentText[] = (ours?.list ?? p.augments).filter((a) => a.rarity === rarity);
          // Owner 2026-11-26: the tree leads; the engine's letter moves into the card's details.
          const list = (tree ? [...pool].sort((x, y) => treeBase(y) - treeBase(x)) : pool).slice(0, limit);
          if (!list.length) return [];
          const grid = el('div', 'grid');
          grid.append(...list.map((a, i) => {
            if (tree) {
              const why = tree.a[a.id] ? tree.a[a.id][1] : 'بلا ملاحظة خاصة بهذا البطل: تبدأ من 50.';
              const tags = () => [el('span', '', why), ...augmentTags(a)];
              const chip = augmentChip(a, false, () => detail.show(a, { tags: tags(), className: `r-${a.rarity}`, missing: AUGMENT_MISSING }));
              chip.querySelector('small.mode')?.remove();
              chip.append(fitBar(Math.max(0, Math.min(100, treeBase(a)))));
              // Owner 2026-11-27 «نسبة الفوز للتعزيز بشكل عام»: the augment's win rate over every champion in our games, beside the fit bar.
              const gw = [a.id, ...((a as { ids?: number[] }).ids ?? [])].map((i) => AUGMENT_WINS[i]).find(Boolean);
              if (gw) chip.append(el('small', 'fit-win', `${gw[0]}% فوز`));
              return stagger(chip, i);
            }
            const site = a as RatedAugment;
            const letter = ours?.grades.get(a.id);
            const win = ours?.wins.get(a.id);
            const chip = stagger(augmentChip(a, false, () => detail.show(a, { tags: augmentTags(a), className: `r-${a.rarity}`, missing: AUGMENT_MISSING }), letter ?? `${site.tierLabel ?? `#${site.rank}`} · ${pct(site.popularity)}`), i);
            if (letter) chip.querySelector('small')!.className = `ov-grade g-${letter}`;
            // Its own label: inside the 24 px letter box the rate spilled out of sight.
            if (letter && win !== undefined) chip.querySelector('small')!.before(el('small', 'mode', `${(100 * win).toFixed(1)}% فوز`));
            return chip;
          }));
          const h = el('h3', 'sub-title', label);
          const wrap = el('div');
          wrap.append(h, grid);
          return [wrap];
        }),
      );
    renderGroups(6);
    let all = false;
    const ranking = rankAugments(c.id, p.augments).catch(() => null);
    void ranking.then((r) => {
      if (!r || !groups.isConnected) return;
      ours = r;
      renderGroups(all ? Infinity : 6);
      // Our list holds every played augment, so it may have more than the site's even when the site's had 6 or fewer (Gragas).
      if (!showAll.isConnected && AUGMENT_GROUPS.some(([rarity]) => r.list.filter((a) => a.rarity === rarity).length > 6)) groups.after(showAll);
    });
    showAll.addEventListener('click', () => {
      all = !all;
      renderGroups(all ? Infinity : 6);
      showAll.textContent = all ? 'عرض أقل' : 'عرض كل التعزيزات';
      if (!all) section.scrollIntoView({ block: 'start', behavior: 'smooth' }); // back to the top of the shortened list
    });
    section.append(groups);
    // Each group shows 6 at first: offer the rest whenever any group has more.
    if (AUGMENT_GROUPS.some(([r]) => p.augments.filter((a) => a.rarity === r).length > 6)) section.append(showAll);
    if (tree) section.append(el('p', 'hint', 'الشريط رقم واحد من 100 لكل تعزيز يجمع ملاءمته للبطل ونتائج مبارياتنا واختيارات صنّاع المحتوى، قبل أي اختيار، ويتغير في نافذة اللعب مع كل تعزيز تأخذه. اضغط التعزيز ليظهر السبب.'));
    else section.append(el('p', 'hint', 'الحرف كما في F7، من مبارياتنا (20%) ونِسب هذا البطل في AramHex وARAMKit (80%): S الأفضل و C الأضعف بين تعزيزات الندرة نفسها.'));
    body.push(section, aiPanel(p, iconButton, ranking)); // our games feed the calculator; they are not shown as a list
  }

  // Skills: priority, spells, path grid.
  if (p.skillOrder.length || p.spells.length) {
    const row = el('div', 'row');
    const left = el('section', 'panel narrow');
    if (p.skillPriority.length) {
      left.append(el('h2', '', 'أولوية القدرات'));
      const pr = el('div', 'icons');
      p.skillPriority.forEach((k, i) => {
        const a = c.abilities.find((x) => x.key === k);
        if (!a) return;
        if (i) pr.append(el('span', 'arrow', '←'));
        const b = iconButton(a, 'ability');
        b.append(el('b', '', k));
        pr.append(b);
      });
      left.append(pr);
    }
    if (p.spells.length) {
      left.append(el('h2', '', 'تعاويذ المستدعي'));
      const sp = el('div', 'icons');
      const key = getFlashKey();
      const spells = key && p.spells.length === 2 ? placeFlash([p.spells[0], p.spells[1]], key) : p.spells;
      sp.append(...spells.map((s) => iconButton(s)));
      left.append(sp);
    }
    row.append(left);
    if (p.skillOrder.length) {
      const path = el('section', 'panel wide');
      path.append(el('h2', '', 'ترتيب رفع القدرات'));
      const grid = el('div', 'skill-grid');
      for (const key of ['Q', 'W', 'E', 'R']) {
        const a = c.abilities.find((x) => x.key === key);
        const label = el('div', 'skill-label');
        if (a) label.append(icon(a.iconUrl), nameEl('span', a));
        grid.append(label);
        for (let lvl = 0; lvl < 18; lvl++) {
          const on = p.skillOrder[lvl] === key;
          grid.append(on ? stagger(el('div', 'cell on', String(lvl + 1)), lvl, 45) : el('div', 'cell'));
        }
      }
      path.append(grid);
      row.append(path);
    }
    body.push(row);
  }

  // Items.
  const slot = (label: string, choices: ItemChoice[], joiner = '') => {
    if (!choices.length) return null;
    const s = el('section', 'panel slot');
    s.append(el('h2', '', label));
    const wrap = el('div', 'icons');
    choices.forEach((ch, i) => {
      if (i && joiner) wrap.append(el('span', 'arrow', joiner));
      const group = el('div', 'choice');
      const ic = el('div', 'icons');
      ic.append(...ch.items.map((it) => iconButton(it)));
      group.append(ic, el('small', '', `${pct(ch.winRate)} فوز`));
      wrap.append(group);
    });
    s.append(wrap);
    return s;
  };
  const items = el('div', 'row items');
  const slots = [
    slot('أيتمات البداية', p.starter ? [p.starter] : []),
    p.core ? (() => {
      const s = el('section', 'panel slot');
      s.append(el('h2', '', 'الأيتمات الأساسية'));
      const wrap = el('div', 'icons');
      p.core.items.forEach((it, i) => {
        if (i) wrap.append(el('span', 'arrow', '←'));
        wrap.append(iconButton(it));
      });
      // The site gives a pick rate, OP.GG a game count.
      s.append(wrap, el('small', '', `${pct(p.core.winRate)} فوز · ${p.core.games ? `${p.core.games.toLocaleString('en')} مباراة` : `${pct(p.core.pickRate)} اختيار`}`));
      return s;
    })() : null,
    slot('الحذاء', p.boots ? [p.boots] : []),
    slot(p.siteBuild ? 'أيتمات أخرى شائعة' : 'خيارات الأيتم الرابع', p.fourth),
    slot('خيارات الأيتم الخامس', p.fifth),
    slot('خيارات الأيتم السادس', p.sixth),
  ].filter((s): s is HTMLElement => s !== null);
  // Owner 2026-11-27 «مابي تشتت»: for a Mayhem champion with a tree, the tree's build is the only build (no site item rows).
  if (slots.length && !(p.mode === 'mayhem' && AUGMENT_TREES[String(c.id)])) {
    items.append(...slots);
    body.push(items);
  }

  // Runes: both trees laid out like the client, chosen runes lit, the rest dimmed.
  if (p.runes) {
    const r = p.runes;
    const s = el('section', 'panel');
    s.append(el('h2', '', `صفحة الرونز · ${pct(r.winRate)} فوز · ${r.games.toLocaleString('en')} مباراة`));
    const rowsEl = (rows: RuneRow[], className = '') =>
      rows.map((row) => {
        const line = el('div', `rune-row ${className}${row.keystone ? ' keystone' : ''}`);
        line.append(...row.options.map((o) => iconButton(o, `ic rune${o.selected ? ' on' : ' off'}`)));
        return line;
      });
    const treeEl = (t: RuneTree | null) => {
      const box = el('div', 'tree');
      if (!t) return box;
      const h = el('div', 'tree-head');
      h.append(iconButton(t.style, 'ic style'), nameEl('span', t.style));
      box.append(h, ...rowsEl(t.rows));
      return box;
    };
    const shards = el('div', 'tree shards');
    shards.append(el('div', 'tree-head', 'الإحصائيات'), ...rowsEl(r.shards, 'small'));
    const trees = el('div', 'runes');
    trees.append(treeEl(r.primary), treeEl(r.sub), shards);
    s.append(trees);
    body.push(s);
  }

  // Lane matchups: whom it beats, who beats it (its own win rate in each matchup).
  if (p.matchups.strong.length || p.matchups.weak.length) {
    const s = el('section', 'panel');
    s.append(el('h2', '', 'المواجهات في المسار'));
    const half = (title: string, list: Matchup[], cls: string) => {
      const box = el('div', `matchups ${cls}`);
      box.append(el('h3', '', title));
      const grid = el('div', 'champ-row');
      grid.append(...list.map((m) => champLink(m.champion, `#/champion/${m.champion.id}/${p.mode}/${p.position ?? 'mid'}`, `${pct(m.winRate)} فوز`)));
      box.append(list.length ? grid : el('p', 'missing', 'لا توجد عينة كافية.'));
      return box;
    };
    const both = el('div', 'matchup-cols');
    both.append(half('يتفوق على', p.matchups.strong, 'good'), half('يعاني أمام', p.matchups.weak, 'bad'));
    s.append(both, el('p', 'hint', `نسبة الفوز هي نسبة فوز ${shownName(c)} في كل مواجهة.`));
    body.push(s);
  }

  if (!body.length && !p.buildError && !noBuild) body.push(el('p', 'missing', 'لا تتوفر بيانات بناء لهذا البطل في هذا الوضع.'));
  return [...top, detail.node, ...body];
}
