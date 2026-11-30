// T331 (owner 2026-11-30 «ارفع الشجره بالبرنامج مع اخر التحديثات», placement «صفحة جديدة في التطبيق»): the augment tree simulator as a page
// of the main window, the design he approved on the artifact (v6): champion, the cards you took, your line and its items, then every card
// of the tree grouped prismatic, gold, silver, event, each group by name, with the tree's score from 100 and how it moved on the last pick,
// then the champion's measured pairs. Scores come from the same code F7 uses (fitPercent), so they are the app's own numbers.
import { AUGMENT_TREES } from '../ai/augmentTreesData.js';
import { adaptItems, buildLine, championPairs, fitPercent, heldLine, neededItems, targetHints } from '../app/augmentTree.js';
import { byId, isError, lcuNow, shownName } from './dom.js';

const MAX_HELD = 6;
const ORDER: Record<string, number> = { prismatic: 0, gold: 1, silver: 2, event: 3 };
const GROUP: Record<string, string> = { prismatic: 'منشورية', gold: 'ذهبية', silver: 'فضية', event: 'أحداث' };
const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const magicItems = /Rabadon|Void Staff|Shadowflame|Nashor|Luden|Liandry|Zhonya|Stormsurge|Malignance|Blackfire|Rylai|Riftmaker|Lich Bane|Archangel|Banshee|Cryptbloom/;

/** True when the champion has an augment tree (the tree page can show it). */
export const hasTree = (championId: number) => !!AUGMENT_TREES[String(championId)];

export async function treeView(root: HTMLElement, alive: () => boolean, championId?: number) {
  root.innerHTML = '<p class="status loading">جاري تحميل الشجرة…</p>';
  const [augs, champs, shop] = await Promise.all([window.lolh.getAugments(), window.lolh.listChampions(), window.lolh.listItems('mayhem')]);
  // T333 (owner «أبيها بالصور»): the line's items as pictures, like the champion page; a name without a picture stays as text.
  const itemIcon = new Map<string, string>(isError(shop) ? [] : shop.list.map((i) => [i.enName, i.iconUrl] as [string, string]));
  if (!alive()) return;
  if (isError(augs) || isError(champs)) { root.innerHTML = `<p class="status">تعذّر تحميل البيانات: ${esc(isError(augs) ? augs.error : isError(champs) ? champs.error : '')}</p>`; return; }
  const card = new Map<number, { name: string; rarity: string }>();
  for (const a of augs.augments) for (const id of [a.id, ...(a.ids ?? [])]) if (!card.has(id)) card.set(id, { name: a.enName || shownName(a), rarity: a.rarity });
  const nameOf = (id: number) => card.get(id)?.name ?? `#${id}`;
  const rc = (id: number) => (card.get(id) ? ` r-${card.get(id)!.rarity}` : '');
  const list = champs.filter((c) => AUGMENT_TREES[String(c.id)]).sort((a, b) => shownName(a).localeCompare(shownName(b)));
  const fromGame = lcuNow()?.championId ?? undefined;
  let champ = championId && AUGMENT_TREES[String(championId)] ? championId : fromGame && AUGMENT_TREES[String(fromGame)] ? fromGame : list[0]?.id;
  let held: number[] = [], last = new Map<number, number>(), query = '';

  root.innerHTML = `<div class="tv" dir="rtl">
    <div class="view-head"><div class="title"><h1>شجرة التعزيزات</h1></div>
      <p class="sub">خذ بطاقات وشاهد درجة كل بطاقة تتغير. الرقم درجة الشجرة من 100، وليس احتمال فوز.</p></div>
    <div class="panel tv-bar"><label for="tv-champ">البطل</label><select id="tv-champ">${list.map((c) => `<option value="${c.id}">${esc(shownName(c))}</option>`).join('')}</select>
      <button id="tv-reset" type="button" class="pill">ابدأ من جديد</button><div class="tv-held" id="tv-held"></div></div>
    <section class="panel" id="tv-build"></section>
    <section class="panel"><h2 id="tv-title">كل البطاقات</h2>
      <div class="tv-legend"><span class="r-prismatic">منشورية</span><span class="r-gold">ذهبية</span><span class="r-silver">فضية</span></div>
      <input id="tv-q" type="search" placeholder="ابحث باسم البطاقة، مثل Eureka"><div class="tv-list" id="tv-list"></div></section>
    <section class="panel"><h2>أزواج محتملة</h2><div id="tv-pairs"></div></section></div>`;
  const sel = byId<HTMLSelectElement>('tv-champ');
  if (champ !== undefined) sel.value = String(champ);

  const render = () => {
    if (champ === undefined) return;
    const tree = AUGMENT_TREES[String(champ)];
    const ids = Object.keys(tree.a).map(Number);
    const rows = ids.map((id) => ({ id, fit: fitPercent(tree, id, held) }))
      .sort((a, b) => (ORDER[card.get(a.id)?.rarity ?? ''] ?? 4) - (ORDER[card.get(b.id)?.rarity ?? ''] ?? 4) || nameOf(a.id).localeCompare(nameOf(b.id)));
    byId('tv-title').textContent = `كل البطاقات (${ids.length})`;
    byId('tv-held').innerHTML = held.length ? held.map((id) => `<span class="tv-chip${rc(id)}">${esc(nameOf(id))}<button type="button" data-drop="${id}" aria-label="أزل">×</button></span>`).join('') : '<span class="muted">لم تأخذ بطاقة بعد</span>';
    const q = query.trim().toLowerCase();
    let group = '';
    byId('tv-list').innerHTML = rows.filter((r) => !q || nameOf(r.id).toLowerCase().includes(q)).map((r) => {
      const g = card.get(r.id)?.rarity ?? 'other', head = g !== group ? `<h3 class="tv-ghead r-${g}">${GROUP[g] ?? 'أخرى'}</h3>` : ''; group = g;
      const before = last.get(r.id), d = before === undefined ? 0 : r.fit - before, isHeld = held.includes(r.id);
      return `${head}<div class="tv-row${rc(r.id)}${isHeld ? ' held' : ''}"><div class="tv-num">${r.fit}</div><div class="tv-name">${esc(nameOf(r.id))}</div>
        <div class="tv-delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d ? (d > 0 ? '+' : '') + d : ''}</div>
        <button type="button" class="pill tv-take" data-take="${r.id}" ${isHeld || held.length >= MAX_HELD ? 'disabled' : ''}>${isHeld ? 'مأخوذة' : 'خذ'}</button></div>`;
    }).join('');
    const line = buildLine(tree, held), followed = heldLine(tree, held);
    const items = line ? line.items : [];
    const built = line ? adaptItems(items, { damage: items.filter((n) => magicItems.test(n)).length >= 3 ? 'magic' : 'physical', frontline: false }, undefined, neededItems(held.map((id) => ({ ids: [id], name: nameOf(id) })))) : { items: [], swaps: [] };
    const swapped = new Set(built.swaps.map((s) => s.in));
    const hints = targetHints(tree, champ, held, []);
    byId('tv-build').innerHTML = line ? `<h2>${followed ? 'خطك الآن' : 'الخط الأول (حتى تأخذ بطاقة)'}</h2><div class="tv-line">${esc(line.name)}</div><div class="muted">${esc(line.why)}</div>
      <div class="tv-items">${built.items.map((n) => { const src = itemIcon.get(n);
        return `<span class="tv-item${swapped.has(n) ? ' swapped' : ''}${src ? ' pic' : ''}" title="${esc(n)}">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ''}<small>${esc(n)}</small></span>`; }).join('')}</div>
      ${built.swaps.length ? `<div class="muted small">${built.swaps.map((s) => esc(s.why)).join('<br>')}</div>` : ''}
      ${hints.map((h) => `<div class="tv-target">زوج الهدف (${esc(h.line)}): ${h.state === 'aim' ? `${esc(nameOf(h.a))} ثم ${esc(nameOf(h.b))}` : `أكمل بـ ${esc(nameOf(h.missing[0]))}`}<br><span class="muted small">${esc(h.why)}</span></div>`).join('')}` : '';
    const pairs = championPairs(champ, held, []);
    byId('tv-pairs').innerHTML = pairs.length ? pairs.map((p) => `<div class="tv-pair"><span><span class="c${rc(p.a)}">${esc(nameOf(p.a))}</span> + <span class="c${rc(p.b)}">${esc(nameOf(p.b))}</span></span><span class="tv-tag">${p.state === 'done' ? 'اكتمل' : p.state === 'half' ? 'تملك واحدة' : ''}</span></div>`).join('') : '<span class="muted">لا أزواج مقيسة لهذا البطل</span>';
  };
  const snapshot = () => { if (champ === undefined) return; const tree = AUGMENT_TREES[String(champ)]; last = new Map(Object.keys(tree.a).map(Number).map((x) => [x, fitPercent(tree, x, held)])); };
  root.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-take]'); if (t) { snapshot(); held = [...held, Number(t.dataset.take)]; render(); return; }
    const d = (e.target as HTMLElement).closest<HTMLElement>('[data-drop]'); if (d) { snapshot(); held = held.filter((x) => x !== Number(d.dataset.drop)); render(); }
  });
  sel.addEventListener('change', () => { champ = Number(sel.value); held = []; last = new Map(); render(); });
  byId('tv-reset').addEventListener('click', () => { held = []; last = new Map(); render(); });
  byId<HTMLInputElement>('tv-q').addEventListener('input', (e) => { query = (e.target as HTMLInputElement).value; render(); });
  render();
}
