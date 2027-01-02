import type { ChampionPage, PageMode } from '../app/championPage.js';
import { fitShade } from './format.js';
import type { Position } from '../stats/opgg.js';
import type { AugmentsResult } from '../texts/augmentsLoader.js';
import type { ItemEntry } from '../app/itemList.js';
import type { TierRow } from '../app/tierList.js';
import type { ProfilePage } from '../app/profilePage.js';
import type { LastPerformance } from '../app/performance.js';
import type { Suggestion } from '../app/suggestions.js';
import type { ApplyResult, FlashKey } from '../lcu/apply.js';
import type { LcuState } from '../lcu/state.js';
import type { Advice } from '../ai/advisor.js';
import type { AppMode, AugmentEffect, AugmentValue, ExperimentalBuild, GameTeams, Listed, OverlayData, PartnersAnswer } from '../main/services.js';
import type { AugmentProgress } from '../ai/augmentProgress.js';
import type { PickSnapshot } from '../main/pickLog.js';
import type { UpdateStatus } from '../main/updater.js';
import type { LanePosition } from '../stats/opgg.js';
import type { RankRow } from '../texts/abilityDetails.js';
import type { ChampionListEntry } from '../texts/champions.js';

export type Reply<T> = T | { error: string };

declare global {
  interface Window {
    lolh: {
      getAugments(): Promise<Reply<AugmentsResult>>;
      listChampions(): Promise<Reply<ChampionListEntry[]>>;
      championPage(id: number, mode: PageMode, position: Position | 'auto'): Promise<Reply<ChampionPage>>;
      listItems(mode: AppMode): Promise<Reply<Listed<ItemEntry>>>;
      tierList(position: LanePosition | 'all', mode: AppMode): Promise<Reply<Listed<TierRow>>>;
      lcuState(): Promise<LcuState>;
      applyToClient(id: number, mode: PageMode, position: Position | 'auto', flash: FlashKey | null): Promise<Reply<ApplyResult>>;
      suggestions(position: LanePosition, enemies: number[], taken: number[]): Promise<Reply<Suggestion[]>>;
      openAugments(championId: number): Promise<Reply<{ id: number; points: number; link?: number; win?: number; games?: number }[]>>;
      championStrengths(ids: number[]): Promise<Reply<{ id: number; points: number }[]>>;
      profile(puuid?: string): Promise<Reply<ProfilePage>>;
      overlayData(): Promise<Reply<OverlayData>>;
      hideOverlay(): Promise<void>;
      /** T403: F7 as a small data-free button (true) or its window (false). */
      setOverlayMini(on: boolean): Promise<void>;
      /** Main says when F7 became the small button or its window (F7 key, the button, the window's ⤡). */
      onOverlayMini(callback: (on: boolean) => void): void;
      /** T404 mini read: a card marked from the app's cards page (the pick log as main holds it after the mark). */
      onOverlayPicks(callback: (snap: PickSnapshot) => void): void;
      /** T404: opens Windows' text reader ahead of the first card read. */
      warmCards(): Promise<void>;
      /** T404: the words on a screenshot of the game's screen, cut to the cards' band. */
      readCards(): Promise<Reply<import('../main/cardReader.js').CardRead>>;
      /** T404 mini read: the small button over the game reads the cards; main adds them to the round and sends the round to the app. */
      readCardsMini(): Promise<Reply<{ read: number; fresh: number; total: number; ms: number }>>;
      /** The round of read cards for the running match and champion, or null. */
      cardRound(): Promise<import('../app/cardRound.js').CardRound | null>;
      /** F7 took a card from the offer it shows: main drops its read round, so the next read starts a new one (owner 2026-12-26). Absent on the phone page. */
      endCardRound?(game: number | undefined, championId: number | undefined): Promise<Reply<null>>;
      /** He picked: the round is over. */
      /** «اخترتها» on the cards page: main marks the card and saves the round, only for the round state `rev` names. */
      pickCard(rev: number | undefined, id: number, fit: { id: number; pct: number }[], logVersion: number | null): Promise<Reply<{ saved: boolean; retrying: boolean; key: string }>>;
      onCardRound(callback: (round: import('../app/cardRound.js').CardRound | null) => void): void;
      /** The end of a round save that was still being retried when «اخترتها» answered. */
      onCardSaved(callback: (note: { key: string; picked?: number; saved: boolean }) => void): void;
      /** A card the read missed, added by hand to the round state `rev` names (null when there is no round yet). */
      addCard(rev: number | null, id: number): Promise<Reply<void>>;
      /** The card a held Transmute card became: main swaps it in the pick log and keeps the pair for study. */
      transmuteResult(game: number, championId: number, from: number, to: number): Promise<Reply<PickSnapshot>>;
      /** The pick log changed (a mark from F7 or the cards page, or a Transmute result). */
      onCardHeld(callback: () => void): void;
      /** His number from 100 for the last Mayhem match that ended while the app ran (src/app/performance.ts), or null. */
      lastPerformance(): Promise<LastPerformance | null>;
      onPerformance(callback: (perf: LastPerformance) => void): void;
      aiBuild(championId: number, augmentIds: number[]): Promise<Reply<Advice>>;
      /** The last augments asked about (app or F7), so F7 can open on them. */
      lastAiPicks(): Promise<{ championId: number; augmentIds: number[] } | null>;
      /** How much more each other augment won alongside the marked ones, in real games. */
      augmentFit(augmentIds: number[]): Promise<Reply<{ id: number; games: number; lift: number }[]>>;
      /** Every augment's effect on its team's win chance, from the team model. */
      augmentEffects(): Promise<Reply<AugmentEffect[]>>;
      /** The build without AI for a champion and the augments taken, each item with why it is in. */
      engineBuild(championId: number, augmentIds: number[], followLines?: boolean, owned?: number[], style?: 'ap' | 'ad' | 'tank' | 'aphp', stacks?: number, progress?: AugmentProgress):
      Promise<Reply<{ item: ItemEntry; why: string[]; offPath?: boolean; missing?: string[]; consumes?: number[] }[]>>;
      /** His stacks by level 15 when his abilities grow with stacks, or null. */
      stackBase(championId: number): Promise<Reply<number | null>>;
      /** The other ways this champion's kit can be built (magic, physical, tank), besides his kit's own. */
      buildStyles(championId: number, augmentIds?: number[], progress?: AugmentProgress): Promise<Reply<('ap' | 'ad' | 'tank' | 'aphp')[]>>;
      cardValues(championId: number, augmentIds: number[], itemIds: number[], progress?: AugmentProgress, offered?: number[], style?: 'ap' | 'ad' | 'tank' | 'aphp', stacks?: number): Promise<Reply<AugmentValue[]>>;
      /** T052: the partners of one held card in the current state (four fight readings), asked when the player opens that card's partners. */
      cardPartners(championId: number, augmentIds: number[], itemIds: number[], focusId: number, progress?: AugmentProgress, style?: 'ap' | 'ad' | 'tank' | 'aphp', stacks?: number): Promise<Reply<PartnersAnswer>>;
      /** A labelled second build no test vouches for, when there is one. */
      experimentalBuild(championId: number, augmentIds: number[]): Promise<Reply<ExperimentalBuild | null>>;
      hasAiKey(): Promise<boolean>;
      setAiKey(key: string): Promise<Reply<void>>;
      clearAiKey(): Promise<Reply<void>>;
      setOverlayEnabled(on: boolean): Promise<boolean>;
      /** «البحث عن لعبة»: F7 found, made again if needed and shown over the game; what was found. */
      rescueOverlay(): Promise<Reply<{ game: boolean; key: boolean; on: boolean; fullscreen: boolean }>>;
      /** The game's display mode from the client (0 fullscreen, 1 windowed, 2 borderless); null without the client. */
      gameWindowMode(): Promise<Reply<number | null>>;
      setBorderless(): Promise<Reply<number | null>>;
      onOverlayShow(callback: (tab?: string) => void): void;
      /** Main's champion, mode and match changed: the open F7 page reads its data again (T037). */
      /** Whether the F7 window is on screen, from main (the page's own visibility stays 'visible' in the app); the browser's on the phone. */
      onOverlayVisible(callback: (shown: boolean) => void): void;
      onOverlayState(callback: (state: { championId: number | null; mode: 'mayhem' | 'arena' | 'aram' | null; game: number | null; between?: boolean; roster?: string }) => void): void;
      /** Both teams once the game is loaded, with ranks and how they compare; null before. */
      setShareGames(on: boolean): Promise<boolean>;
      /** Error reports (T419): the player's own yes, asked once apart from game sharing. True when a server exists to send to. */
      setSendErrors(on: boolean): Promise<boolean>;
      gameTeams(): Promise<Reply<GameTeams | null>>;
      gameProgress(championId: number, fresh?: boolean): Promise<Reply<{ game: number; level?: number; items?: number[] }>>;
      /** The pick log main keeps for this match (src/main/pickLog.ts): mark or unmark one augment; main records the level and the order. */
      pickMark(game: number, championId: number, id: number, on: boolean): Promise<Reply<PickSnapshot>>;
      /** The player's statement that every pick was marked, in order, when taken; main accepts it only when the log allows it. */
      pickDeclare(game: number, championId: number): Promise<Reply<PickSnapshot>>;
      /** With wait, the log once marks still being recorded are in (after an F7 reload). */
      pickLog(game: number, championId: number, wait?: boolean): Promise<Reply<PickSnapshot | null>>;
      /** T308: one offered round and the card he took, saved by main for the running match (src/main/offerLog.ts). */
      offerLog(entry: { game: number; championId: number; held: number[]; offered: number[]; picked: number; fit?: { id: number; pct: number }[]; hy?: { id: number; pct: number }[]; scorer?: string; keys?: Record<string, 'Q' | 'W' | 'E'>; reads?: number[][] }): Promise<Reply<{ saved: boolean }>>;
      /** F7 on the phone: starts or stops the page; its link (with the access key) while on. */
      setWebPage(on: boolean): Promise<Reply<{ url: string | null }>>;
      /** Windows Firewall: replace any rule for this app (a block from a cancelled prompt, or one for private networks only) with an allow rule
       *  for every network type, once, after Windows asks the player (UAC). */
      allowPhoneFirewall(): Promise<Reply<{ ok: boolean }>>;
      updateStatus(): Promise<{ version: string; status: UpdateStatus }>;
      checkUpdate(): Promise<UpdateStatus>;
      installUpdate(): Promise<void>;
      hasUpdateKey(): Promise<boolean>;
      setUpdateKey(key: string): Promise<Reply<void>>;
      onUpdateStatus(callback: (status: UpdateStatus) => void): void;
      onLcuState(callback: (state: LcuState) => void): void;
      exportDiagnostics(): Promise<Reply<{ saved: string | null }>>;
    };
  }
}

export const isError = <T>(r: Reply<T>): r is { error: string } => typeof r === 'object' && r !== null && 'error' in r;

export const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** A fit bar like the stat sites': filled to pct (0–100), labelled as a fit out of 100 so it is not read as a win chance. */
/** `was` (T503, owner 2026-12-16 «ب»): the card's fit before any card was taken. A second, faint bar of the same rounded shape shows it on the same
 *  track: behind the fill and longer than it when the fit fell, inside a dimmed fill when the fit rose (owner «حسن التصميم»: one shape,
 *  never a square patch); no text, nothing when the two are equal. */
export function fitBar(pct: number, was?: number): HTMLElement {
  const box = el('span', 'fit-bar-box');
  const bar = el('span', 'fit-bar');
  const fill = el('i');
  fill.style.width = `${pct}%`;
  fill.className = pct >= 70 ? 'hi' : pct >= 45 ? 'mid' : 'lo';
  bar.append(fill);
  const shade = fitShade(pct, was);
  if (shade) {
    const s = el('u', shade.rose ? `up ${fill.className}` : 'down');
    s.style.width = `${shade.rose ? shade.from : shade.from + shade.width}%`;
    if (shade.rose) fill.classList.add('dim');
    bar.append(s);
  }
  box.append(bar, el('b', '', `ملاءمة ${pct}/100`));
  return box;
}

/** T463 (owner 2026-12-14 «اعتمد»): an offered card's estimated win chance against the other offered cards (offerWinChance), one decimal.
 *  The bar spans 40-60% so the small real differences between offered cards can be seen. */
export function winBar(pct: number): HTMLElement {
  const box = el('span', 'fit-bar-box');
  const bar = el('span', 'fit-bar');
  const fill = el('i');
  fill.style.width = `${Math.max(0, Math.min(100, (pct - 40) * 5))}%`;
  fill.className = pct >= 51 ? 'hi' : pct >= 49 ? 'mid' : 'lo';
  bar.append(fill);
  box.append(bar, el('b', '', `فوز ⁦${pct.toFixed(1)}%⁩`)); // isolated: in right-to-left text the % would land before the number
  box.title = 'فرصة فوز تقديرية مقارنة بالبطاقات المعروضة معها (50% = متوسطها).';
  return box;
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function icon(src: string, className = ''): HTMLImageElement {
  const img = el('img', className);
  img.src = src;
  img.alt = '';
  img.loading = 'lazy';
  return img;
}

// The owner plays with the English client: English names by default, descriptions always Arabic.
let nameLang: 'en' | 'ar' = 'en';
try {
  if (localStorage.getItem('nameLang') === 'ar') nameLang = 'ar';
} catch {
  // storage unavailable: keep the default
}
export const getNameLang = () => nameLang;

/** Settings → "مكان الفلاش": null keeps Flash wherever the player has it in the client. */
let flashKey: FlashKey | null = null;
try {
  const v = localStorage.getItem('flashKey');
  if (v === 'D' || v === 'F') flashKey = v;
} catch {
  // storage unavailable: keep the client's keys
}
export const getFlashKey = () => flashKey;
export function setFlashKey(v: FlashKey | null) {
  flashKey = v;
  try {
    localStorage.setItem('flashKey', v ?? 'keep');
  } catch {
    // not remembered this time; harmless
  }
}
export function setNameLang(v: 'en' | 'ar') {
  nameLang = v;
  try {
    localStorage.setItem('nameLang', v);
  } catch {
    // not remembered this time; harmless
  }
}

// The side menu's mode drives every page (items map, augment filter, champion build).
const APP_MODES: AppMode[] = ['normal', 'aram', 'mayhem', 'arena'];
let appMode: AppMode = 'normal';
try {
  const saved = localStorage.getItem('appMode') as AppMode | null;
  if (saved && APP_MODES.includes(saved)) appMode = saved;
} catch {
  // storage unavailable: keep the default
}
export const getAppMode = () => appMode;
export function setAppMode(v: AppMode) {
  appMode = v;
  try {
    localStorage.setItem('appMode', v);
  } catch {
    // not remembered this time; harmless
  }
}
/** Tier numbers (1 = best) as the stat sites' letter grades. */
export const TIER_LETTER: Record<number, string> = { 1: 'S+', 2: 'S', 3: 'A', 4: 'B', 5: 'C' };
export const MODE_TITLE: Record<AppMode, string> = { normal: "Summoner's Rift", aram: 'ARAM', mayhem: 'ARAM Mayhem', arena: 'Arena' };
/** Champion-page build mode for an app mode ("normal" opens the ranked build). */
export const PAGE_MODE: Record<AppMode, PageMode> = { normal: 'ranked', aram: 'aram', mayhem: 'mayhem', arena: 'arena' };

interface Named {
  name: string;
  enName: string;
}
export const shownName = (x: Named) => (nameLang === 'en' && x.enName ? x.enName : x.name);
export const otherName = (x: Named) => (shownName(x) === x.name ? x.enName : x.name);
export function nameEl<K extends keyof HTMLElementTagNameMap>(tag: K, x: Named, className = ''): HTMLElementTagNameMap[K] {
  const node = el(tag, className, shownName(x));
  node.dir = 'auto';
  return node;
}

export interface Describable extends Named {
  html: string;
  iconUrl: string;
  ranks?: RankRow[];
}

/**
 * Cooldown/cost per level. Rows equal at every level become one "التبريد: 7ث" line;
 * the rest share a table whose first column (on the right) is level 1.
 */
export function rankTable(rows: RankRow[] | undefined): HTMLElement | null {
  if (!rows?.length) return null;
  const box = el('div', 'ranks');
  const varying = rows.filter((r) => r.values.some((v) => v !== r.values[0]));
  for (const r of rows.filter((x) => !varying.includes(x))) box.append(el('div', 'rank-line', `${r.label}: ${r.values[0]}`));
  if (varying.length) {
    const table = el('table', 'rank-table');
    const head = el('tr');
    head.append(el('th', '', 'المستوى'), ...varying[0].values.map((_, i) => el('th', '', String(i + 1))));
    table.append(head);
    for (const r of varying) {
      const tr = el('tr');
      tr.append(el('th', '', r.label), ...r.values.map((v) => el('td', '', v)));
      table.append(tr);
    }
    box.append(table);
  }
  return box;
}

/** The sticky panel that shows one item/rune/ability/augment: name, other-language name, Arabic description. */
export function detailPanel() {
  const node = el('section', 'panel detail');
  node.hidden = true;
  return {
    node,
    show(x: Describable | undefined, opts: { tags?: HTMLElement[]; className?: string; missing?: string } = {}) {
      node.hidden = !x;
      if (!x) return;
      node.className = `panel detail ${opts.className ?? ''}`;
      void node.offsetWidth; // restart the slide-in animation for each new pick
      node.classList.add('enter');
      const title = nameEl('h3', x);
      title.append(...(opts.tags ?? []));
      const other = el('div', 'en', otherName(x));
      other.dir = 'auto';
      const desc = el('p');
      if (x.html) desc.innerHTML = x.html; // safe: produced by cleanText (escaped text, whitelisted tags only)
      else {
        desc.className = 'missing';
        desc.textContent = opts.missing ?? 'لا يوجد وصف.';
      }
      const body = el('div');
      body.append(...[title, other, rankTable(x.ranks), desc].filter((n): n is HTMLElement => n !== null));
      node.replaceChildren(icon(x.iconUrl), body);
    },
  };
}

/** A row of pill buttons; calls onChange with the clicked value. */
export function pills(label: string, options: [string, string][], active: string, onChange: (value: string) => void): HTMLElement {
  const group = el('div', 'pills');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  for (const [value, text] of options) {
    const b = el('button', `pill${value === active ? ' active' : ''}`, text);
    b.type = 'button';
    b.addEventListener('click', () => {
      for (const other of group.children) other.classList.toggle('active', other === b);
      onChange(value);
    });
    group.append(b);
  }
  return group;
}

export function searchBox(placeholder: string): { node: HTMLElement; input: HTMLInputElement } {
  const node = el('label', 'search');
  const input = el('input');
  input.type = 'search';
  input.placeholder = placeholder;
  input.autocomplete = 'off';
  node.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>';
  node.prepend(input);
  return { node, input };
}

export const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

/** A small champion card that opens its page: portrait, name, and an optional line under it. */
export function champLink(c: ChampionListEntry, href: string, caption = '', className = 'champ mini'): HTMLAnchorElement {
  const a = el('a', className);
  a.href = href;
  a.append(icon(c.portraitUrl), nameEl('span', c));
  if (caption) a.append(el('small', '', caption));
  return a;
}

// Latest League client state, kept here so any view can read it; app.ts feeds it.
let lcu: LcuState | undefined;
export const lcuNow = () => lcu;
let page = new AbortController();
/** For listeners that belong to the page on screen: route() drops them when it shows another page. */
export const pageSignal = () => page.signal;
export function nextPage() {
  page.abort();
  page = new AbortController();
}

export function setLcu(s: LcuState) {
  lcu = s;
  document.dispatchEvent(new CustomEvent<LcuState>('lcu', { detail: s }));
}

const PART: [keyof ApplyResult, string][] = [['runes', 'الرونز'], ['items', 'الأيتمات'], ['spells', 'تعاويذ المستدعي']];
/** One line per written part: "✓ الرونز", or the reason it failed. Parts with nothing to write are left out. */
export function applyLines(r: ApplyResult): { ok: boolean; text: string }[] {
  return PART.flatMap(([k, label]) => (r[k] === 'none' ? [] : [{ ok: r[k] === 'ok', text: r[k] === 'ok' ? `✓ ${label}` : `✗ ${label}: ${r[k]}` }]));
}

let toastEl: HTMLElement | undefined;
let toastTimer: number | undefined;
/** A short notice at the bottom of the window (used when runes are applied automatically). */
export function toast(lines: string[]) {
  toastEl ??= document.body.appendChild(el('div', 'toast'));
  toastEl.replaceChildren(...lines.map((l) => el('div', '', l)));
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl?.classList.remove('show'), 6000);
}

/** Sets the entry-animation delay for the i-th element of a list (capped so long lists don't drag). */
export function stagger<T extends HTMLElement>(node: T, i: number, stepMs = 14): T {
  node.style.setProperty('--delay', `${Math.min(i, 40) * stepMs}ms`);
  return node;
}

// Hover card: one floating element for the whole app, filled from a WeakMap so any node can carry a description.
interface TipContent {
  x: Describable;
  tags?: () => HTMLElement[];
  className?: string;
  missing?: string;
}
const tips = new WeakMap<Element, TipContent>();
let tipEl: HTMLElement | undefined;
let tipTimer: number | undefined;
let tipFor: Element | undefined;

/** Shows a small description card when the pointer rests on `node`. */
export function withTooltip<T extends HTMLElement>(node: T, x: Describable, opts: Omit<TipContent, 'x'> = {}): T {
  tips.set(node, { x, ...opts });
  node.removeAttribute('title'); // the native tooltip would double up
  return node;
}

function findTip(target: EventTarget | null): [Element, TipContent] | undefined {
  for (let n = target instanceof Element ? target : null; n; n = n.parentElement) {
    const t = tips.get(n);
    if (t) return [n, t];
  }
  return undefined;
}

function placeTip(anchor: Element) {
  if (!tipEl) return;
  const a = anchor.getBoundingClientRect();
  // offsetWidth/Height: the real size (getBoundingClientRect would include the entry animation's scale-down);
  // clientWidth/Height: the window without its scrollbar.
  const t = { width: tipEl.offsetWidth, height: tipEl.offsetHeight };
  const { clientWidth: vw, clientHeight: vh } = document.documentElement;
  const gap = 10;
  let top = a.bottom + gap;
  if (top + t.height > vh - 8) top = Math.max(8, a.top - t.height - gap); // no room below: flip above
  const left = Math.max(8, Math.min(a.left + a.width / 2 - t.width / 2, vw - t.width - 8));
  tipEl.style.top = `${top}px`;
  tipEl.style.left = `${left}px`;
}

function showTip(anchor: Element, c: TipContent) {
  if (!anchor.isConnected) return; // re-rendered during the hover delay: it would place the card at the corner
  tipEl ??= document.body.appendChild(el('div', 'tooltip'));
  tipEl.className = `tooltip ${c.className ?? ''}`;
  const head = el('div', 'tip-head');
  const title = nameEl('strong', c.x);
  title.append(...(c.tags?.() ?? []));
  const other = el('div', 'en', otherName(c.x));
  other.dir = 'auto';
  const names = el('div');
  names.append(title, other);
  head.append(icon(c.x.iconUrl), names);
  const desc = el('div', 'tip-body');
  if (c.x.html) desc.innerHTML = c.x.html; // safe: produced by cleanText (escaped text, whitelisted tags only)
  else {
    desc.className = 'tip-body missing';
    desc.textContent = c.missing ?? 'لا يوجد وصف.';
  }
  tipEl.replaceChildren(...[head, rankTable(c.x.ranks), desc].filter((n): n is HTMLElement => n !== null));
  placeTip(anchor);
  tipEl.classList.add('show');
}

export function hideTip() {
  clearTimeout(tipTimer);
  tipFor = undefined;
  tipEl?.classList.remove('show');
}

document.addEventListener('pointerover', (e) => {
  const hit = findTip(e.target);
  if (!hit) {
    if (tipFor && !tipFor.isConnected) hideTip(); // its anchor was re-rendered away
    return;
  }
  if (hit[0] === tipFor) return;
  clearTimeout(tipTimer);
  tipFor = hit[0];
  tipTimer = window.setTimeout(() => showTip(hit[0], hit[1]), 120); // short delay: no flicker while sweeping across icons
});
document.addEventListener('pointerout', (e) => {
  if (!tipFor) return;
  const into = (e as PointerEvent).relatedTarget;
  if (into instanceof Node && tipFor.contains(into)) return;
  hideTip();
});
addEventListener('scroll', hideTip, true);
addEventListener('hashchange', hideTip);

/** The stacks field: empty means the engine's estimate (shown as the placeholder); a number rebuilds on it. */
export function stackInput(base: number, value: number | undefined, change: (n: number | undefined) => void): HTMLElement {
  const box = el('label', 'stack-field');
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.step = '1';
  input.placeholder = String(base);
  if (value !== undefined) input.value = String(value);
  input.addEventListener('change', () => {
    const n = input.value.trim() === '' ? undefined : Math.max(0, Math.round(Number(input.value)));
    change(n !== undefined && Number.isFinite(n) ? n : undefined);
  });
  box.append(el('span', '', 'تراكماتك الآن'), input, el('small', 'hint', `فارغ: تقدير ${base} عند المستوى 15`));
  return box;
}
