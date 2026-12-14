import { pickScores, type PickScore } from '../ai/champPick.js';
import { CHAMPION_KITS } from '../ai/championKits.js';
import { fillsGaps, teamGaps } from '../ai/teamFit.js';
import type { LcuState } from '../lcu/state.js';
import type { ChampionListEntry } from '../texts/champions.js';
import { champLink, el, isError, lcuNow, PAGE_MODE, pageSignal, stagger } from './dom.js';

const kitOf = new Map(CHAMPION_KITS.map((k) => [k.id, k]));

/**
 * Champ select in ARAM and Mayhem: the champions the player can take (the ones offered and the bench) and what the team
 * took. Mayhem: each choice gets a win chance against the other choices (T466 pick model from our own games: the champion's own
 * strength, what it adds to the team, how it did with these allies), a bar and a short reason, the best first (owner «اعتمد»
 * 2026-12-14). ARAM keeps the outside strength order. Hidden otherwise.
 */
export function pickPanel(): HTMLElement {
  const panel = el('section', 'panel suggest pick-panel');
  panel.hidden = true;
  let shownKey = '';
  const update = async (s: LcuState | undefined) => {
    const on = s?.phase === 'ChampSelect' && (s.mode === 'mayhem' || s.mode === 'aram');
    const choices = on ? [...new Set([...(s.championId ? [s.championId] : []), ...s.offered, ...s.bench])] : [];
    if (!s || !on || !choices.length) {
      panel.hidden = true;
      shownKey = '';
      return;
    }
    const key = `${s.mode}|${s.championId}|${choices.join(',')}|${s.allies.join(',')}`;
    if (key === shownKey) return;
    shownKey = key;
    const list = await window.lolh.listChampions();
    if (key !== shownKey || isError(list)) return;
    const gaps = teamGaps(s.allies);
    const lacks = [...(gaps.frontline ? ['خط أمامي'] : []), ...(gaps.damage ? [gaps.damage === 'magic' ? 'ضرر سحري' : 'ضرر جسدي'] : [])];
    const href = (id: number) => `#/champion/${id}/${PAGE_MODE[s.mode!]}`;
    const body: HTMLElement[] = [el('h2', '', 'اختر بطلك')];
    if (s.mode === 'mayhem') body.push(pickRows(pickScores(choices, s.allies), list, s.championId ?? undefined, href, gaps));
    else body.push(await aramRow(choices, s, list, href, gaps));
    if (key !== shownKey) return;
    if (s.allies.length) {
      const team = el('div', 'champ-row');
      team.append(...s.allies.flatMap((id, i) => { const c = list.find((x) => x.id === id); return c ? [stagger(champLink(c, href(id)), i)] : []; }));
      body.push(el('h3', 'sub-title', 'اختيارات فريقك'), team);
    }
    const note = s.mode === 'mayhem'
      ? 'النسبة فرصة فوز تقديرية مقارنة بالأبطال المعروضين معها (50% = متوسطهم)، من 463 ألف لعبة: قوة البطل، وما يكمّله في الفريق، وانسجامه مع حلفائك.'
      : 'الرقم: فرق نسبة فوز البطل عن 50% من AramHex وARAMKit، بالنقاط.';
    body.push(el('p', 'hint', `${s.allies.length && lacks.length ? `ينقص فريقك: ${lacks.join('، ')}. ` : ''}${note}`));
    panel.hidden = false;
    panel.replaceChildren(...body);
  };
  void update(lcuNow());
  const onLcu = (e: Event) => (panel.isConnected ? void update((e as CustomEvent<LcuState>).detail) : document.removeEventListener('lcu', onLcu));
  document.addEventListener('lcu', onLcu, { signal: pageSignal() });
  return panel;
}

/** Mayhem rows: name, win chance with a bar, and why (strength in our games, what it fills, the ally it did best with). */
function pickRows(scores: PickScore[], list: ChampionListEntry[], me: number | undefined, href: (id: number) => string, gaps: ReturnType<typeof teamGaps>): HTMLElement {
  const name = (id: number) => list.find((x) => x.id === id)?.enName ?? String(id);
  const why = (p: PickScore) => {
    const out: string[] = [], st = p.parts.strength;
    if (st >= 1.5) out.push(`قوي في ألعابنا (⁦+${st.toFixed(1)}⁩)`);
    else if (st <= -1.5) out.push(`أضعف في ألعابنا (⁦−${Math.abs(st).toFixed(1)}⁩)`);
    const fills = [...(p.damage ? [p.damage === 'magic' ? 'ضرر سحري' : 'ضرر جسدي'] : []), ...p.fills.filter((f) => !/ضرر (سحري|جسدي)/.test(f))];
    if (fills.length) out.push(`يكمّل: ${fills.slice(0, 2).join('، ')}`);
    if (p.partner !== undefined) out.push(`ينسجم مع ${name(p.partner)}`);
    if (!fills.length && p.parts.team <= -1) {
      const k = kitOf.get(p.id);
      if (k?.traits.includes('frontline') && !gaps.frontline) out.push('فريقك عنده خط أمامي');
      else if (k?.damage === 'magic' && gaps.damage !== 'magic') out.push('فريقك فيه ضرر سحري كافٍ');
      else if (k?.damage === 'physical' && gaps.damage !== 'physical') out.push('فريقك فيه ضرر جسدي كافٍ');
    }
    return out.slice(0, 3).join(' · ') || 'قريب من متوسط الاختيارات';
  };
  const rows = el('div', 'pick-rows');
  rows.append(...scores.flatMap((p, i) => {
    const c = list.find((x) => x.id === p.id); if (!c) return [];
    const r = el('div', `pick-row${i === 0 ? ' best' : ''}${p.id === me ? ' me' : ''}`);
    const who = champLink(c, href(p.id), '', 'pick-who');
    if (i === 0) who.append(el('span', 'pick-tag', 'الأفضل'));
    if (p.id === me) who.append(el('span', 'pick-tag me', 'بطلك'));
    const win = el('div', 'pick-win'), bar = el('div', 'pick-bar'), fill = el('i', p.win >= 51 ? 'hi' : p.win <= 49 ? 'lo' : 'mid');
    fill.style.width = `${Math.max(4, Math.min(100, 50 + 5 * (p.win - 50)))}%`;
    bar.append(fill); win.append(el('b', '', `فوز ⁦${p.win.toFixed(1)}%⁩`), bar);
    r.append(who, win, el('div', 'pick-why', why(p)));
    return [stagger(r, i)];
  }));
  return rows;
}

/** ARAM: the outside strength order, as before (the pick model was measured on Mayhem games only). */
async function aramRow(choices: number[], s: LcuState, list: ChampionListEntry[], href: (id: number) => string, gaps: ReturnType<typeof teamGaps>): Promise<HTMLElement> {
  const scores = await window.lolh.championStrengths([...choices, ...s.allies]);
  const points = new Map(scores && !isError(scores) ? scores.map((x) => [x.id, x.points]) : []);
  const caption = (id: number) => (points.has(id) ? `${points.get(id)! > 0 ? '+' : ''}${points.get(id)!.toFixed(1)}` : '');
  const sorted = [...choices].sort((a, b) => (points.get(b) ?? 0) - (points.get(a) ?? 0));
  const row = el('div', 'champ-row');
  row.append(...sorted.flatMap((id, i) => {
    const c = list.find((x) => x.id === id);
    const text = [caption(id), ...(fillsGaps(id, gaps) ? ['يكمّل'] : [])].filter(Boolean).join(' · ');
    return c ? [stagger(champLink(c, href(id), text, `champ mini ${id === s.championId ? 'me' : ''}${i === 0 && points.size ? ' best' : ''}`), i)] : [];
  }));
  return row;
}

