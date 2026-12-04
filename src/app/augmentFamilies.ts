import { FAMILY_GROUPS, FAMILY_PAIRS, type Named } from '../ai/familyData.js';

/** T398 (owner 2026-12-04 «اوك اكمل هذا التفكير السليم»): the augment family an offered card completes with the cards already held, its
 *  mechanism in one sentence, and the item it leans on. Families are written from the card texts and kept only where held-out games
 *  proved them (knowledge/aug-item-trial-2026-12-03/families-app.json). Text only: the pair links already sit in the fit (AUG_LINKS).
 *  Wording follows what the player holds (Codex review 2026-12-04): a pair is not called a trio, and an item is named as what the pair
 *  leans on, never as missing (the overlay knows the augments, not the items). */
export type FamilyNote = { family: string; text: string };

const is = (n: Named, id: number) => n[1].includes(id);
const held = (n: Named, h: number[]) => n[1].some((x) => h.includes(x));
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join('، ')} و${names[names.length - 1]}`);

export function familyNote(id: number, picked: number[]): FamilyNote | undefined {
  // 1. a proven pair with a held card
  for (const p of FAMILY_PAIRS) {
    const other = is(p.a, id) ? p.b : is(p.b, id) ? p.a : undefined;
    if (!other || is(other, id) || !held(other, picked)) continue;
    // the reason names both cards, so the partner is not repeated
    const extra = p.need ? ` يقوى كثيراً بـ ${p.need}.` : p.items?.length ? ` يقوى بـ ${p.items.join(' أو ')}.` : '';
    return { family: p.f, text: `${p.why}${extra}` };
  }
  // 2. the third card of a held pair
  for (const p of FAMILY_PAIRS) {
    if (p.cards?.some((c) => is(c, id)) && held(p.a, picked) && held(p.b, picked)) return { family: p.f, text: `القطعة الثالثة لـ ${p.a[0]} + ${p.b[0]}. ${p.cardWhy ?? ''}`.trim() };
  }
  // 3. three-card families
  for (const g of FAMILY_GROUPS) {
    if (g.users && g.givers) {
      const users = g.users.filter((u) => !is(u, id) && held(u, picked)).map((u) => u[0]), givers = g.givers.filter((u) => !is(u, id) && held(u, picked)).map((u) => u[0]);
      const me = [...g.users, ...g.givers].find((u) => is(u, id))?.[0];
      const isUser = g.users.some((u) => is(u, id)), isGiver = g.givers.some((u) => is(u, id));
      const note = (n: string | undefined) => (n && g.giverNote?.[n] ? ` ${n} ${g.giverNote[n]}` : '');
      if (isGiver && users.length >= 2) return { family: g.f, text: `القطعة الثالثة لـ ${users.slice(0, 2).join(' + ')}: ${me} يكثّر اندفاعك. ${g.why}${note(me)}` };
      if (isGiver && users.length) return { family: g.f, text: `${me} يكثّر اندفاعك، و${users[0]} يعمل عند الاندفاع.${note(me)}` };
      if (isUser && users.length && givers.length) return { family: g.f, text: `القطعة الثالثة مع ${users[0]} و${givers[0]}. ${g.why}${note(givers[0])}` };
      if (isUser && givers.length) return { family: g.f, text: `${givers[0]} يكثّر اندفاعك، و${me} يعمل عند الاندفاع.${note(givers[0])}` };
      if (isUser && users.length) return { family: g.f, text: `مع ${users[0]}: الاثنان يعملان عند الاندفاع. بطاقة تكثّر الاندفاع (${g.givers.map((n) => n[0]).join(' أو ')}) تكمل الثلاثي.` };
    }
    if (g.cards && g.min && g.cards.some((c) => is(c, id))) {
      const me = g.cards.find((c) => is(c, id))![0];
      const bad = (x: string, y: string) => (g.bad ?? []).some(([a, b]) => (a === x && b === y) || (a === y && b === x));
      // a qualifying subset: the offered card plus held mates, with no bad pair anywhere inside it
      const set = [me];
      for (const c of g.cards) if (c[0] !== me && held(c, picked) && !set.some((s) => bad(s, c[0]))) set.push(c[0]);
      if (set.length < g.min) continue;
      // each card is named once; a card with both roles goes to the "each cast" side unless nothing else brings the ult back
      const isMore = (c: string) => !!g.more?.includes(c), isEach = (c: string) => !!g.each?.includes(c);
      const moreOnly = set.filter((c) => isMore(c) && !isEach(c)), eachOnly = set.filter((c) => isEach(c) && !isMore(c));
      for (const c of set.filter((c) => isMore(c) && isEach(c))) (moreOnly.length ? eachOnly : moreOnly).push(c);
      const text = moreOnly.length && eachOnly.length ? `${list(moreOnly)} تعيد الألتي أسرع، و${list(eachOnly)} تعطي أثراً عند الألتي (حسب تبريدها)، فيتكرر أثرها.`
        : moreOnly.length ? `${list(moreOnly)} كلها تعيد الألتي أسرع، فتستعمله أكثر.`
        : `${list(eachOnly)} تعطي أثراً عند الألتي (حسب تبريدها). بطاقة تعيد الألتي أسرع (${(g.more ?? []).slice(0, 2).join(' أو ')}) تكرر أثرها.`;
      return { family: g.f, text };
    }
  }
  return undefined;
}
