// T404 mini read (owner 2026-12-04 «زر صغير اضغطه يقرا ، تتغير معي صفحة التطبيق الاساسية واختار منها», preview 6 «اعتمد»):
// the app's own page for the cards «اقرأ» read on the small bar. A reroll read adds its new cards to the round (main keeps it);
// «اخترتها» marks the card in the match's pick log and saves the round (offered, held, taken, each read) for later study.
import { CHAMPION_KITS } from '../ai/championKits.js';
import { AUGMENT_TREES } from '../ai/augmentTreesData.js';
import { enemyCounts, setAltFoes, type EnemyCounts } from '../app/augmentTree.js';
import { cardRows } from '../app/cardRows.js';
import type { CardRound } from '../app/cardRound.js';
import { el, icon, isError, toast } from './dom.js';
import { findOfferMatches } from './search.js';

const champIcon = (id: number) => `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${id}.png`;
const ltr = (text: string, className = '') => { const b = el('b', className, text); b.dir = 'ltr'; return b; };
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const empty = (root: HTMLElement, text: string) => { const page = el('section', 'cards-page'); page.append(el('p', 'hint', text)); root.replaceChildren(page); };

let picking = false;
/** Picks whose round save was not done when «اخترتها» answered: the save's key and the card's English name. */
const savingNames = new Map<string, string>();
/** Every card name this page has drawn, for a save answered after a restart (only its card id known). */
const cardNames = new Map<number, string>();
/** The late answer of such a save, naming its card, so it can't be taken for a newer pick's result (Codex reviews 4 and 6). */
export function savedNote(note: { key: string; picked?: number; saved: boolean }): string {
  const name = savingNames.get(note.key) ?? (note.picked === undefined ? undefined : cardNames.get(note.picked) ?? `بطاقة ${note.picked}`);
  if (note.saved) savingNames.delete(note.key);
  const of = name ? ` (${name})` : '';
  return note.saved ? `✓ حُفظ العرض للدراسة${of}.` : `✗ لم يُحفظ العرض للدراسة${of} بعد. سيُعاد مع القراءة التالية.`;
}

const SCAN_HINT = 'اضغط زر المسح في الشريط فوق اللعبة والبطاقات ظاهرة.';
const TRANSMUTE = /^Transmute: /;
/** The rarity a Transmute card turns into, from its name (Transmute: Gold → gold); Chaos has none. */
const transmuteTo = (enName: string) => enName.replace(TRANSMUTE, '').toLowerCase();
/** The held Transmute card whose result is not told yet: it stays in the pick log until he names the card it became. */
const heldTransmute = (held: readonly number[], name: (id: number) => string) => held.find((id) => TRANSMUTE.test(name(id)));
/** The hand-add box was used: the redraw after the add puts the cursor back in it. */
let refocusAdd = false;

/** What the cards page has to show now: a round to pick from, or a Transmute card waiting for its result. The app's window opens or
 *  leaves the page by this (app.ts). */
export async function cardsWaiting(): Promise<{ round: boolean; transmute: boolean }> {
  const [round, data] = await Promise.all([window.lolh.cardRound().catch(() => null), window.lolh.overlayData()]);
  if (isError(data) || !data.champion || data.game === undefined || data.mode !== 'mayhem') return { round: false, transmute: false };
  const snap = await window.lolh.pickLog(data.game, data.champion.id).catch(() => null);
  const held = snap && !isError(snap) ? snap.held.map((h) => h.id) : [];
  const names = new Map(data.augments.map((a) => [a.id, a.enName]));
  const live = !!round && round.championId === data.champion.id && !round.ids.some((id) => held.includes(id));
  return { round: live, transmute: heldTransmute(held, (id) => names.get(id) ?? '') !== undefined };
}

export async function cardsView(root: HTMLElement, alive: () => boolean) {
  root.replaceChildren(el('p', 'hint', 'جارٍ التحميل…'));
  const [round, data] = await Promise.all([window.lolh.cardRound().catch(() => null), window.lolh.overlayData()]);
  if (!alive()) return;
  if (isError(data) || !data.champion) return empty(root, round ? 'تغيّرت المباراة. اقرأ البطاقات من جديد.' : SCAN_HINT);
  if (round && data.champion.id !== round.championId) return empty(root, 'تغيّرت المباراة. اقرأ البطاقات من جديد.');
  const championId = data.champion.id;
  const game = round?.game ?? data.game;
  // In a Mayhem match (a round, or his live level read): the hand-add box and the pick log.
  const inGame = !!round || (data.mode === 'mayhem' && data.live !== undefined && game !== undefined);
  if (!inGame || game === undefined) return empty(root, SCAN_HINT);
  const tree = AUGMENT_TREES[String(championId)];
  if (!tree) return empty(root, 'لا توجد بيانات لهذا البطل بعد.');
  const [snap, teams] = await Promise.all([
    window.lolh.pickLog(game, championId).catch(() => null),
    window.lolh.gameTeams().catch(() => null),
  ]);
  if (!alive()) return;
  const held = snap && !isError(snap) ? snap.held.map((h) => h.id) : [];
  // The pick log's state these numbers were drawn from: main refuses the pick if it changed meanwhile (an F7 mark), and this page redraws.
  const logVersion = snap && !isError(snap) ? snap.version : null;
  const foes: EnemyCounts | undefined = teams && !isError(teams)
    ? { ...enemyCounts(CHAMPION_KITS, teams.enemy.map((p) => p.championId)), allies: enemyCounts(CHAMPION_KITS, teams.mine.map((p) => p.championId).filter((c) => c !== championId)) }
    : undefined;
  setAltFoes(foes);   // the alternate build moves its defence to the enemy's damage type
  // A card of this round already taken (in F7): the offer is over; its cards are not shown, and a hand-added card starts the next round.
  const offer = round && !round.ids.some((id) => held.includes(id)) ? round : null;
  const ids = offer?.ids ?? [];
  const aug = new Map(data.augments.map((a) => [a.id, a]));
  // One name can have several items (other modes' copies, e.g. 22xxxx, 77xxxx with other art): the base item (lowest id) gives the picture
  // (owner 2026-12-04 «فيه ايتمات صورها قديمه»: Guinsoo's Rageblade showed another mode's art).
  const itemIcon = new Map<string, string>();
  for (const i of [...data.items, ...data.boots].sort((a, b) => a.id - b.id)) if (!itemIcon.has(i.enName)) itemIcon.set(i.enName, i.iconUrl);
  const rows = cardRows(tree, ids, held, foes, championId);
  const top = rows[0]?.total;
  const total = new Map(rows.map((r) => [r.id, r.total]));
  const isBest = (id: number) => ids.length > 1 && total.get(id) === top;
  const fresh = new Set(offer && offer.fresh.length < offer.ids.length ? offer.fresh : []); // the first read: nothing is "new"
  const manual = new Set(offer?.manual ?? []);
  const enName = (id: number) => aug.get(id)?.enName || aug.get(id)?.name || String(id);
  for (const a of data.augments) cardNames.set(a.id, a.enName || a.name);
  const transmute = heldTransmute(held, enName);

  const page = el('section', 'cards-page');
  // Head: the champion and the cards he holds; how many were read first, how many a reroll added and how many he added by hand.
  const head = el('div', 'cr-head');
  const who = el('div', 'cr-who');
  who.append(icon(champIcon(championId), 'champ'), el('b', 'en', data.champion.enName || data.champion.name));
  if (held.length) {
    const h = el('span', 'cr-held', 'عندك');
    for (const id of held) { const a = aug.get(id); if (a) { const i = icon(a.iconUrl); i.title = a.enName || a.name; h.append(i); } }
    who.append(h);
  }
  const added = ids.filter((id) => fresh.has(id)).length;
  const hint = transmute !== undefined && !ids.length ? 'في انتظار نتيجة التحويل'
    : !ids.length ? 'لا بطاقات مقروءة بعد'
    : `${added ? `${ids.length - added} + ${added} بعد الرول` : `${ids.length} بطاقات`}${manual.size ? ` · ${manual.size} يدوية` : ''}`;
  head.append(who, el('small', 'hint', hint));
  page.append(head);

  // Owner 2026-12-05 (preview «اعتمد»): after he takes a Transmute card, the page asks, in the list itself, which card it became.
  if (transmute !== undefined) page.append(transmuteBox(game, championId, transmute, data.augments, held, enName));

  // Eight slots in the order read; the best is gold; a hand-added card says so.
  if (ids.length) {
    const slots = el('div', 'cr-slots');
    for (let i = 0; i < 8; i++) {
      const id = ids[i];
      if (id === undefined) { slots.append(el('div', 'cr-slot empty', String(i + 1))); continue; }
      const s = el('div', `cr-slot${isBest(id) ? ' best' : ''}${manual.has(id) ? ' manual' : ''}`);
      const name = el('span', 'en', enName(id)); name.dir = 'ltr';
      s.append(icon(aug.get(id)?.iconUrl ?? ''), name, el('b', '', String(total.get(id) ?? '')));
      if (fresh.has(id)) s.append(el('span', 'cr-new', 'جديدة'));
      slots.append(s);
    }
    page.append(slots);
  } else if (transmute === undefined) page.append(el('p', 'hint', SCAN_HINT));
  // A card the read missed: typed here, it joins the round (and F7) like a read card (owner 2026-12-05 «هل يمكنني اضافتها يدويا؟»).
  if (ids.length < 8) {
    const choices = data.augments.filter((a) => !ids.includes(a.id) && !held.includes(a.id));
    page.append(finderBox('cr-add', 'بطاقة ما قرأها التصوير؟ اكتب اسمها', choices, async (a) => {
      refocusAdd = true;
      const r = await window.lolh.addCard(round?.rev ?? null, a.id).catch(() => ({ error: 'تعذّر الاتصال بالبرنامج' }));
      if (isError(r)) { refocusAdd = false; toast([`✗ لم تُضف البطاقة: ${r.error}`]); }
    }, refocusAdd));
    refocusAdd = false;
  }

  // One row per card, best first: the chips that make its number, the line it leads to, its items, «اخترتها».
  for (const r of rows) {
    const row = el('div', `cr-row${isBest(r.id) ? ' best' : ''}`);
    if (fresh.has(r.id)) row.append(el('span', 'cr-new', 'جديدة'));
    const mid = el('div', 'cr-mid');
    const name = el('span', 'cr-name en', enName(r.id)); name.dir = 'ltr';
    const chips = el('div', 'cr-chips');
    for (const c of r.chips) {
      const chip = el('span', `cr-chip${c.base ? '' : c.n > 0 ? ' plus' : ' minus'}`, `${c.label} `);
      chip.append(ltr(c.base ? String(c.n) : signed(c.n)));
      chips.append(chip);
    }
    const eq = el('span', 'cr-chip eq', '= '); eq.append(ltr(String(r.total))); chips.append(eq);
    // owner 12-28: the card's text moved here from F7
    const text = aug.get(r.id)?.html, desc = el('p', 'cr-desc');
    if (text) desc.innerHTML = text; // safe: produced by cleanText (escaped text, whitelisted tags only)
    mid.append(name, ...(text ? [desc] : []), chips);
    if (r.line) { const line = el('div', 'cr-line', 'إذا أخذتها ← '); line.append(el('b', '', r.line)); mid.append(line); }
    const items = el('div', 'cr-items');
    for (const n of r.items) { const src = itemIcon.get(n); if (src) { const i = icon(src); i.title = n; items.append(i); } }
    if (items.childElementCount) mid.append(items);
    const pick = el('button', 'cr-pick', 'اخترتها') as HTMLButtonElement;
    pick.type = 'button';
    pick.addEventListener('click', () => void choose(offer!, r.id, total, logVersion, enName(r.id)));
    row.append(icon(aug.get(r.id)?.iconUrl ?? ''), mid, el('span', 'cr-num', String(r.total)), pick);
    page.append(row);
  }
  root.replaceChildren(page);
  page.querySelector<HTMLInputElement>('input[data-refocus]')?.focus();
}

type Card = { id: number; name: string; enName: string; iconUrl: string; rarity?: string };

/** A box inside the list: type part of a card's name, its matches show as pills; a click (or Enter with one match) takes it. */
function finderBox(className: string, label: string | HTMLElement, choices: Card[], take: (a: Card) => Promise<void>, focus = false) {
  const box = el('div', className);
  const input = el('input') as HTMLInputElement;
  input.dir = 'ltr';
  input.placeholder = 'Tap Dancer…';
  if (focus) input.dataset.refocus = '1';
  const hits = el('div', 'cr-hits');
  let busy = false;
  const go = async (a: Card) => { if (busy) return; busy = true; try { await take(a); } finally { busy = false; } };
  const draw = () => {
    const found = findOfferMatches(choices, input.value).slice(0, 6);
    hits.replaceChildren(...found.map((a) => {
      const pill = el('button', 'cr-hit') as HTMLButtonElement;
      pill.type = 'button';
      const name = el('span', '', a.enName || a.name); name.dir = 'ltr';
      pill.append(icon(a.iconUrl), name);
      pill.addEventListener('click', () => void go(a));
      return pill;
    }));
    return found;
  };
  input.addEventListener('input', () => void draw());
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const found = draw(); if (found.length === 1) void go(found[0]!); } });
  box.append(typeof label === 'string' ? el('label', '', label) : label, input, hits);
  return box;
}

/** The held Transmute card and a finder for the card it became; the cards of the rarity it names come first (Transmute: Gold → gold). */
function transmuteBox(game: number, championId: number, from: number, all: Card[], held: number[], enName: (id: number) => string) {
  const want = transmuteTo(enName(from));
  const choices = all.filter((a) => !held.includes(a.id) && !TRANSMUTE.test(a.enName))
    .sort((x, y) => Number(y.rarity === want) - Number(x.rarity === want));
  const label = el('div', 'cr-from');
  const src = all.find((a) => a.id === from)?.iconUrl;
  const text = el('span', '', 'أخذت ');
  text.append(ltr(enName(from)), '. ما البطاقة التي خرجت لك؟');
  label.append(...(src ? [icon(src)] : []), text);
  const box = finderBox('cr-add cr-trans', label, choices, async (a) => {
    const r = await window.lolh.transmuteResult(game, championId, from, a.id).catch(() => ({ error: 'تعذّر الاتصال بالبرنامج' }));
    toast([isError(r) ? `✗ لم تُسجَّل النتيجة: ${r.error}` : `✓ صارت ${a.enName || a.name} بدل ${enName(from)}، وحُفظت للدراسة.`]);
  });
  box.append(el('small', 'hint', 'تحلّ مكان بطاقة التحويل في بطاقاتك وفي النسب.'));
  return box;
}

/** He took this card: main checks the round is still the one drawn here, marks it in the match's pick log (the same log F7 marks),
 *  saves the round for later study and ends it (Codex review: the pick runs in main, against the log as it is now). */
async function choose(round: CardRound, id: number, total: Map<number, number>, logVersion: number | null, name: string) {
  if (picking) return;
  picking = true;
  try {
    const fit = round.ids.every((c) => total.has(c)) ? round.ids.map((c) => ({ id: c, pct: total.get(c)! })) : [];
    const r = await window.lolh.pickCard(round.rev, id, fit, logVersion).catch(() => ({ error: 'تعذّر الاتصال بالبرنامج' }));
    if (!isError(r) && !r.saved) savingNames.set(r.key, name);
    if (isError(r)) toast([`✗ لم يُسجَّل الاختيار: ${r.error}`]);
    else toast([r.saved ? '✓ سُجّلت البطاقة. اقرأ العرض التالي.' : r.retrying ? '✓ سُجّلت البطاقة. حفظ العرض للدراسة يُعاد تلقائياً.' : '✓ سُجّلت البطاقة، لكن لم يُحفظ العرض للدراسة بعد. سيُعاد مع القراءة التالية.']);
  } finally { picking = false; }
}
