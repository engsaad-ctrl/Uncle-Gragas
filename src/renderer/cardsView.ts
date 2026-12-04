// T404 mini read (owner 2026-12-04 «زر صغير اضغطه يقرا ، تتغير معي صفحة التطبيق الاساسية واختار منها», preview 6 «اعتمد»):
// the app's own page for the cards «اقرأ» read on the small bar. A reroll read adds its new cards to the round (main keeps it);
// «اخترتها» marks the card in the match's pick log and saves the round (offered, held, taken, each read) for later study.
import { CHAMPION_KITS } from '../ai/championKits.js';
import { AUGMENT_TREES } from '../ai/augmentTreesData.js';
import { enemyCounts, type EnemyCounts } from '../app/augmentTree.js';
import { cardRows } from '../app/cardRows.js';
import type { CardRound } from '../app/cardRound.js';
import { el, icon, isError, toast } from './dom.js';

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

export async function cardsView(root: HTMLElement, alive: () => boolean) {
  root.replaceChildren(el('p', 'hint', 'جارٍ التحميل…'));
  const round = await window.lolh.cardRound().catch(() => null);
  if (!alive()) return;
  if (!round || !round.ids.length) return empty(root, 'اضغط زر المسح في الشريط فوق اللعبة والبطاقات ظاهرة.');
  const data = await window.lolh.overlayData();
  if (!alive()) return;
  if (isError(data) || data.champion?.id !== round.championId) return empty(root, 'تغيّرت المباراة. اقرأ البطاقات من جديد.');
  const tree = AUGMENT_TREES[String(round.championId)];
  if (!tree) return empty(root, 'لا توجد شجرة لهذا البطل بعد.');
  const [snap, teams] = await Promise.all([
    window.lolh.pickLog(round.game, round.championId).catch(() => null),
    window.lolh.gameTeams().catch(() => null),
  ]);
  if (!alive()) return;
  const held = snap && !isError(snap) ? snap.held.map((h) => h.id) : [];
  // The pick log's state these numbers were drawn from: main refuses the pick if it changed meanwhile (an F7 mark), and this page redraws.
  const logVersion = snap && !isError(snap) ? snap.version : null;
  const foes: EnemyCounts | undefined = teams && !isError(teams)
    ? { ...enemyCounts(CHAMPION_KITS, teams.enemy.map((p) => p.championId)), allies: enemyCounts(CHAMPION_KITS, teams.mine.map((p) => p.championId).filter((c) => c !== round.championId)) }
    : undefined;
  // A card of this round already taken (in F7): the offer is over; main would refuse a second pick from it.
  if (round.ids.some((id) => held.includes(id))) return empty(root, 'أخذت بطاقة من هذا العرض. اقرأ العرض التالي.');
  const ids = round.ids;
  const aug = new Map(data.augments.map((a) => [a.id, a]));
  // One name can have several items (other modes' copies, e.g. 22xxxx, 77xxxx with other art): the base item (lowest id) gives the picture
  // (owner 2026-12-04 «فيه ايتمات صورها قديمه»: Guinsoo's Rageblade showed another mode's art).
  const itemIcon = new Map<string, string>();
  for (const i of [...data.items, ...data.boots].sort((a, b) => a.id - b.id)) if (!itemIcon.has(i.enName)) itemIcon.set(i.enName, i.iconUrl);
  const rows = cardRows(tree, ids, held, foes, round.championId);
  const top = rows[0]?.total;
  const total = new Map(rows.map((r) => [r.id, r.total]));
  const isBest = (id: number) => ids.length > 1 && total.get(id) === top;
  const fresh = new Set(round.fresh.length < round.ids.length ? round.fresh : []); // the first read: nothing is "new"
  const enName = (id: number) => aug.get(id)?.enName || aug.get(id)?.name || String(id);
  for (const a of data.augments) cardNames.set(a.id, a.enName || a.name);

  const page = el('section', 'cards-page');
  // Head: the champion and the cards he holds; how many were read first and how many a reroll added.
  const head = el('div', 'cr-head');
  const who = el('div', 'cr-who');
  who.append(icon(champIcon(round.championId), 'champ'), el('b', 'en', data.champion.enName || data.champion.name));
  if (held.length) {
    const h = el('span', 'cr-held', 'عندك');
    for (const id of held) { const a = aug.get(id); if (a) { const i = icon(a.iconUrl); i.title = a.enName || a.name; h.append(i); } }
    who.append(h);
  }
  const added = ids.filter((id) => fresh.has(id)).length;
  head.append(who, el('small', 'hint', added ? `${ids.length - added} + ${added} بعد الرول` : `${ids.length} بطاقات`));
  page.append(head);

  // Eight slots in the order read; the best is gold.
  const slots = el('div', 'cr-slots');
  for (let i = 0; i < 8; i++) {
    const id = ids[i];
    if (id === undefined) { slots.append(el('div', 'cr-slot empty', String(i + 1))); continue; }
    const s = el('div', `cr-slot${isBest(id) ? ' best' : ''}`);
    const name = el('span', 'en', enName(id)); name.dir = 'ltr';
    s.append(icon(aug.get(id)?.iconUrl ?? ''), name, el('b', '', String(total.get(id) ?? '')));
    if (fresh.has(id)) s.append(el('span', 'cr-new', 'جديدة'));
    slots.append(s);
  }
  page.append(slots);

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
    mid.append(name, chips);
    if (r.line) { const line = el('div', 'cr-line', 'إذا أخذتها ← '); line.append(el('b', '', r.line)); mid.append(line); }
    const items = el('div', 'cr-items');
    for (const n of r.items) { const src = itemIcon.get(n); if (src) { const i = icon(src); i.title = n; items.append(i); } }
    if (items.childElementCount) mid.append(items);
    const pick = el('button', 'cr-pick', 'اخترتها') as HTMLButtonElement;
    pick.type = 'button';
    pick.addEventListener('click', () => void choose(round, r.id, total, logVersion, enName(r.id)));
    row.append(icon(aug.get(r.id)?.iconUrl ?? ''), mid, el('span', 'cr-num', String(r.total)), pick);
    page.append(row);
  }
  root.replaceChildren(page);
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
