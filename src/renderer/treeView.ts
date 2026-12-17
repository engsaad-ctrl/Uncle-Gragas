// T331 (owner 2026-11-30 «ارفع الشجره بالبرنامج مع اخر التحديثات», placement «صفحة جديدة في التطبيق»): the augment tree simulator as a page
// of the main window, the design he approved on the artifact (v6): champion, the cards you took, your line and its items, then every card
// of the tree grouped prismatic, gold, silver, event, each group by name, with the tree's score from 100 and how it moved on the last pick,
// then the champion's measured pairs. Scores come from the same code F7 uses (fitPercent), so they are the app's own numbers.
import { AUGMENT_TREES } from '../ai/augmentTreesData.js';
import { buildRowHtml, mergeNotes } from './questSlots.js';
import { adaptItems, buildKind, buildLine, buildName, buildWhy, cardKey, championPairs, fitOffer, fitRaw, hasStrength, isSiteWhy, lineTitle, neededItems, popularLine, popularOther, strongEdge, strongShown, targetHints, type CompactTree, ADAPT_FLEX } from '../app/augmentTree.js';
import { buyOrder } from '../app/buyOrder.js';
import { byId, isError, lcuNow, pageSignal, shownName } from './dom.js';
import { findChampions } from './search.js';

const MAX_HELD = 6;
const ORDER: Record<string, number> = { prismatic: 0, gold: 1, silver: 2, event: 3 };
const GROUP: Record<string, string> = { prismatic: 'منشورية', gold: 'ذهبية', silver: 'فضية', event: 'أحداث' };
const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const magicItems = /Rabadon|Void Staff|Shadowflame|Nashor|Luden|Liandry|Zhonya|Stormsurge|Malignance|Blackfire|Rylai|Riftmaker|Lich Bane|Archangel|Banshee|Cryptbloom/;

// Metro map (owner 2026-12-02 «خريطة المترو»): each build line is a route; its ink says the damage kind (AD scarlet, AP cobalt,
// heal green, else amber tank/utility). The scores are the same fitRaw numbers; the map only draws them.
const healItems = /Moonstone|Redemption|Ardent|Flowing Water|Helia|Dawncore|Mikael|Shurelya|Locket|Knight's Vow/;
const routeInk = (items: string[]) => { const k = buildKind(items); if (k) return k; return items.filter((n) => healItems.test(n)).length >= 2 ? 'heal' : 'tank'; };
const INK_AR: Record<string, string> = { ad: 'AD', ap: 'AP', heal: 'دعم', tank: 'تحمّل' };
const STOPS = 7;

/** True when the champion has an augment tree (the tree page can show it). */
export const hasTree = (championId: number) => !!AUGMENT_TREES[String(championId)];

export async function treeView(root: HTMLElement, alive: () => boolean, championId?: number) {
  root.innerHTML = '<p class="status loading">جاري تحميل الشجرة…</p>';
  // The page's own signal, taken before any wait: route() aborts it when another page shows (review 2026-12-05: #view is never
  // replaced, so each visit used to add one more click listener that stayed for good).
  const signal = pageSignal();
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
  const option = (c: (typeof list)[number]) => `<option value="${c.id}">${esc(shownName(c))}</option>`;
  const fromGame = lcuNow()?.championId ?? undefined;
  let champ = championId && AUGMENT_TREES[String(championId)] ? championId : fromGame && AUGMENT_TREES[String(fromGame)] ? fromGame : list[0]?.id;
  let held: number[] = [], last = new Map<number, number>(), query = '';

  root.innerHTML = `<div class="tv metro" dir="rtl">
    <div class="tv-bar">
      <div class="tv-pick"><label for="tv-cq">البطل</label><input id="tv-cq" type="search" placeholder="ابحث: Ahri أو أهري" aria-label="ابحث عن بطل"><select id="tv-champ" aria-label="البطل">${list.map(option).join('')}</select></div>
      <div class="tv-trip"><span class="tv-trip-label">محطاتك</span><div class="tv-held" id="tv-held"></div><button id="tv-reset" type="button" class="tv-ghost">ابدأ من جديد</button></div>
    </div>
    <div class="tv-stage">
      <section class="tv-map" aria-labelledby="tv-map-h">
        <div class="tv-map-head"><h1 id="tv-map-h">خريطة الشجرة</h1><p class="sub">اضغط محطة لتأخذها. الرقم من 100، وليس نسبة فوز.</p></div>
        <div class="tv-routes" id="tv-map"></div>
        <div class="tv-key" aria-hidden="true"><span class="k passed"><i></i>مأخوذة</span><span class="k next"><i></i>التالية</span><span class="k xchg"><i></i>تقاطع</span></div>
      </section>
      <aside class="tv-next" aria-labelledby="tv-next-h"><h2 id="tv-next-h">المحطة التالية</h2><ol id="tv-next"></ol></aside>
    </div>
    <section class="tv-build" id="tv-build"></section>
    <div class="tv-lower">
      <section class="tv-table"><div class="tv-table-head"><h2 id="tv-title">كل البطاقات</h2>
        <div class="tv-legend"><span class="r-prismatic">منشورية</span><span class="r-gold">ذهبية</span><span class="r-silver">فضية</span></div></div>
        <input id="tv-q" type="search" placeholder="ابحث باسم البطاقة، مثل Eureka" aria-label="ابحث باسم البطاقة"><div class="tv-list" id="tv-list"></div></section>
      <section class="tv-pairs"><h2>أزواج محتملة</h2><div id="tv-pairs"></div></section>
    </div></div>`;
  const sel = byId<HTMLSelectElement>('tv-champ');
  if (champ !== undefined) sel.value = String(champ);

  const render = () => {
    if (champ === undefined) return;
    const tree = AUGMENT_TREES[String(champ)];
    const ids = Object.keys(tree.a).map(Number);
    // T340: the change is measured on the unclamped fit, so a card past 100 still shows its move; the number stays 0-100.
    const rows = ids.map((id) => ({ id, fit: fitRaw(tree, id, held) }))
      .sort((a, b) => (ORDER[card.get(a.id)?.rarity ?? ''] ?? 4) - (ORDER[card.get(b.id)?.rarity ?? ''] ?? 4) || nameOf(a.id).localeCompare(nameOf(b.id)));
    byId('tv-title').textContent = `كل البطاقات (${ids.length})`;
    byId('tv-held').innerHTML = held.length ? held.map((id) => `<span class="tv-chip${rc(id)}">${esc(nameOf(id))}<button type="button" data-drop="${id}" aria-label="أزل ${esc(nameOf(id))}">×</button></span>`).join('') : '<span class="muted">لم تأخذ بطاقة بعد</span>';
    drawMap(tree, rows);
    const q = query.trim().toLowerCase();
    let group = '';
    byId('tv-list').innerHTML = rows.filter((r) => !q || nameOf(r.id).toLowerCase().includes(q)).map((r) => {
      const g = card.get(r.id)?.rarity ?? 'other', head = g !== group ? `<h3 class="tv-ghead r-${g}">${GROUP[g] ?? 'أخرى'}</h3>` : ''; group = g;
      // T420 (Codex re-review P2): a card's twin id counts as held, so the same card cannot be taken twice
      const before = last.get(r.id), d = before === undefined ? 0 : r.fit - before, isHeld = held.some((h) => cardKey(h) === cardKey(r.id));
      return `${head}<div class="tv-row${rc(r.id)}${isHeld ? ' held' : ''}"><div class="tv-num">${Math.max(0, Math.min(100, r.fit))}</div><div class="tv-name">${esc(nameOf(r.id))}</div>
        <div class="tv-delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d ? (d > 0 ? '+' : '') + d : ''}</div>
        <button type="button" class="tv-take" data-take="${r.id}" ${isHeld || held.length >= MAX_HELD ? 'disabled' : ''}>${isHeld ? 'مأخوذة' : 'خذ'}</button></div>`;
    }).join('');
    // T349 (owner 2026-12-01 «نعم، طبّقه»): the strongest line with his cards leads; the line most players build follows when it differs.
    const line = buildLine(tree, held), edge = strongEdge(tree, held);
    const other = popularOther(tree, held, line); // T420: only when it really differs (more than 3 items)
    const items = line ? line.items : [];
    const built = line ? adaptItems(items, { damage: items.filter((n) => magicItems.test(n)).length >= 3 ? 'magic' : 'physical', frontline: false }, undefined, neededItems(held.map((id) => ({ ids: [id], name: nameOf(id) }))), { champion: champ, held }, ADAPT_FLEX.slots) : { items: [], swaps: [] };
    const swapped = new Set(built.swaps.map((s) => s.in));
    const hints = targetHints(tree, champ, held, []);
    byId('tv-build').innerHTML = line ? `<h2>${lineTitle(tree, held)}</h2><div class="tv-line ink-${routeInk(line.items)}"><i class="tv-bullet"></i>${esc(buildName(line.name, built.items))}</div><div class="muted">${esc(buildWhy(line, built.items, tree, held))}</div>
      <div class="muted small">${strongShown(tree, held) ? `فاز لاعبوه أكثر في مبارياتنا بنحو ${edge.toFixed(1)} نقطة من الخط الشائع.` : other ? `أغلب اللاعبين يبنون ${esc(other.name)}.` : popularLine(tree, held)?.name !== line.name ? 'يتبع بطاقاتك.' : hasStrength(tree) ? 'ما يبنيه أغلب اللاعبين، ولا خط أقوى منه بفرق واضح.' : 'ما يبنيه أغلب اللاعبين.'}</div>
      <div class="tv-items">${buildRowHtml(built, (xs) => buyOrder(xs, champ, held), (n) => { const src = itemIcon.get(n);
        return `<span class="tv-item${swapped.has(n) ? ' swapped' : ''}${src ? ' pic' : ''}" title="${esc(n)}">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ''}<small>${esc(n)}</small></span>`; })}</div>
      ${mergeNotes(built).map((t) => `<div class="muted small q-note">${esc(t)}</div>`).join('')}
      ${built.swaps.length ? `<div class="muted small">${built.swaps.map((s) => esc((s.opt ? 'اختياري: ' : '') + s.why)).join('<br>')}</div>` : ''}
      ${other ? `<h3 class="tv-alt">ما يبنيه أغلب اللاعبين: ${esc(other.name)}</h3><div class="tv-items">${buyOrder(other.items, champ, held).map((n) => { const src = itemIcon.get(n);
        return `<span class="tv-item${src ? ' pic' : ''}" title="${esc(n)}">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ''}<small>${esc(n)}</small></span>`; }).join('')}</div>` : ''}
      ${hints.map((h) => `<div class="tv-target">زوج الهدف (${esc(h.line)}): ${h.state === 'aim' ? `${esc(nameOf(h.a))} ثم ${esc(nameOf(h.b))}` : `أكمل بـ ${esc(nameOf(h.missing[0]))}`}<br><span class="muted small">${esc(h.why)}</span></div>`).join('')}` : '';
    const pairs = championPairs(champ, held, []);
    byId('tv-pairs').innerHTML = pairs.length ? pairs.map((p) => `<div class="tv-pair"><span><span class="c${rc(p.a)}">${esc(nameOf(p.a))}</span> + <span class="c${rc(p.b)}">${esc(nameOf(p.b))}</span></span><span class="tv-tag">${p.state === 'done' ? 'اكتمل' : p.state === 'half' ? 'تملك واحدة' : ''}</span></div>`).join('') : '<span class="muted">لا أزواج مقيسة لهذا البطل</span>';
  };
  // The map: one route per build line; its stations are the cards held on it (passed), then its best cards by the same score.
  const drawMap = (tree: CompactTree, rows: { id: number; fit: number }[]) => {
    const fit = new Map(rows.map((r) => [r.id, r.fit]));
    const linesOf = (id: number) => tree.a[id]?.[2] ?? [];
    const followed = buildLine(tree, held), fIdx = followed ? tree.lines.findIndex((l) => l[0] === followed.name) : -1;
    const full = held.length >= MAX_HELD;
    const score = (id: number) => Math.max(0, Math.min(100, fit.get(id) ?? 0));
    byId('tv-map').innerHTML = tree.lines.map(([name, , items], l) => {
      const on = rows.filter((r) => linesOf(r.id).includes(l));
      const passed = held.filter((h) => linesOf(h).includes(l));
      const ahead = on.filter((r) => !held.includes(r.id)).sort((a, b) => b.fit - a.fit).map((r) => r.id);
      const stops = [...passed, ...ahead].slice(0, Math.max(STOPS, passed.length + 2));
      const nextId = l === fIdx ? ahead[0] : undefined;
      const ink = routeInk(items);
      const stations = stops.map((id) => {
        const isHeld = held.includes(id), cls = [isHeld ? 'passed' : '', id === nextId ? 'next' : '', linesOf(id).length > 1 ? 'xchg' : ''].filter(Boolean).join(' ');
        const label = `${nameOf(id)}، الدرجة ${score(id)}${isHeld ? '، مأخوذة' : ''}`;
        return `<li class="stop ${cls}"><button type="button" data-take="${id}" ${isHeld || full ? 'disabled' : ''} aria-label="${esc(label)}">
          <i class="ring"></i><b class="stop-name">${esc(nameOf(id))}</b><span class="stop-num">${score(id)}</span></button></li>`;
      }).join('');
      return `<div class="route ink-${ink}${fIdx < 0 || l === fIdx ? ' on' : ' dim'}"><div class="route-label"><i class="tv-bullet"></i><b>${esc(name)}</b><small>${INK_AR[ink]}${l === fIdx ? ' · خطك' : ''}</small></div>
        <ol class="route-track">${stations}</ol></div>`;
    }).join('');
    // The "next stop" board: the three best cards not taken, each with one reason from the same scoring code.
    const top = rows.filter((r) => !held.includes(r.id)).sort((a, b) => b.fit - a.fit).slice(0, 3);
    // T396: the sites' reason never displaces the tree's own why on this one-reason board.
    const why = new Map(fitOffer(tree, top.map((r) => r.id), held).map((f) => [f.id, f.because.find((b) => !isSiteWhy(b)) ?? f.why ?? '']));
    byId('tv-next').innerHTML = top.map((r, i) => {
      const before = last.get(r.id), d = before === undefined ? 0 : r.fit - before;
      const inks = [...new Set(linesOf(r.id).map((l) => routeInk(tree.lines[l]?.[2] ?? [])))];
      return `<li class="board${rc(r.id)}"><span class="board-n">${i + 1}</span><div class="board-main"><b class="board-name">${esc(nameOf(r.id))}</b>
        <span class="board-inks">${inks.map((k) => `<i class="tv-bullet ink-${k}" title="${INK_AR[k]}"></i>`).join('')}</span>
        ${why.get(r.id) ? `<p class="board-why">${esc(why.get(r.id))}</p>` : ''}</div>
        <div class="board-side"><span class="board-num">${score(r.id)}</span><span class="tv-delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d ? (d > 0 ? '+' : '') + d : ''}</span>
        <button type="button" class="tv-take" data-take="${r.id}" ${full ? 'disabled' : ''}>خذ</button></div></li>`;
    }).join('') || '<li class="muted">أخذت كل البطاقات</li>';
  };
  const snapshot = () => { if (champ === undefined) return; const tree = AUGMENT_TREES[String(champ)]; last = new Map(Object.keys(tree.a).map(Number).map((x) => [x, fitRaw(tree, x, held)])); };
  root.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-take]'); if (t) { snapshot(); held = [...held, Number(t.dataset.take)]; render(); return; }
    const d = (e.target as HTMLElement).closest<HTMLElement>('[data-drop]'); if (d) { snapshot(); held = held.filter((x) => x !== Number(d.dataset.drop)); render(); }
  }, { signal });
  sel.addEventListener('change', () => { champ = Number(sel.value); held = []; last = new Map(); render(); });
  // T339 (owner 2026-12-01 «نعم، ابنِه»): typing narrows the champion list; when the shown champion drops out, the first match opens.
  byId<HTMLInputElement>('tv-cq').addEventListener('input', (e) => {
    const found = findChampions(list, (e.target as HTMLInputElement).value);
    sel.innerHTML = found.map(option).join('');
    if (!found.length) return;
    if (!found.some((c) => c.id === champ)) { champ = found[0].id; held = []; last = new Map(); }
    sel.value = String(champ); render();
  });
  byId('tv-reset').addEventListener('click', () => { held = []; last = new Map(); render(); });
  byId<HTMLInputElement>('tv-q').addEventListener('input', (e) => { query = (e.target as HTMLInputElement).value; render(); });
  render();
}
