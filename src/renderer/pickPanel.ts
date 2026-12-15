import { pickScores, type PickScore } from '../ai/champPick.js';
import { fillsGaps, teamGaps } from '../ai/teamFit.js';
import type { LcuState } from '../lcu/state.js';
import type { ChampionListEntry } from '../texts/champions.js';
import { pickReason } from './pickReason.js';
import { champLink, el, isError, lcuNow, PAGE_MODE, pageSignal, stagger } from './dom.js';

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
    if (key !== shownKey) return;
    if (isError(list)) { shownKey = ''; panel.hidden = true; return; } // T480 (Codex review 5): no stale rows; the next snapshot retries
    // T475 (Codex): only champions the catalog knows enter the scores, so an unknown id cannot shift the mean or take the best badge.
    const shown = choices.filter((id) => list.some((x) => x.id === id));
    if (!shown.length) { panel.hidden = true; return; }
    const gaps = teamGaps(s.allies);
    const lacks = [...(gaps.frontline ? ['خط أمامي'] : []), ...(gaps.damage ? [gaps.damage === 'magic' ? 'ضرر سحري' : 'ضرر جسدي'] : [])];
    const href = (id: number) => `#/champion/${id}/${PAGE_MODE[s.mode!]}`;
    const body: HTMLElement[] = [el('h2', '', 'اختر بطلك')];
    if (s.mode === 'mayhem') body.push(pickRows(pickScores(shown, s.allies), list, s.championId ?? undefined, href, s.allies.filter((a) => !shown.includes(a))));
    else body.push(aramRow(shown, s, list, href, gaps));
    if (s.allies.length) {
      const team = el('div', 'champ-row');
      team.append(...s.allies.flatMap((id, i) => { const c = list.find((x) => x.id === id); return c ? [stagger(champLink(c, href(id)), i)] : []; }));
      body.push(el('h3', 'sub-title', 'اختيارات فريقك'), team);
    }
    if (s.mode === 'mayhem') body.push(el('p', 'hint', `${s.allies.length && lacks.length ? `ينقص فريقك: ${lacks.join('، ')}. ` : ''}النسبة فرصة فوز تقديرية مقارنة بالأبطال المعروضين معها (50% = متوسطهم)، من 463 ألف لعبة: قوة البطل، وما يكمّله في الفريق، وانسجامه مع حلفائك.`));
    else if (s.allies.length && lacks.length) body.push(el('p', 'hint', `ينقص فريقك: ${lacks.join('، ')}. كلمة «يكمّل» تدل على من يسدّ ذلك.`));
    panel.hidden = false;
    panel.replaceChildren(...body);
  };
  void update(lcuNow());
  const onLcu = (e: Event) => (panel.isConnected ? void update((e as CustomEvent<LcuState>).detail) : document.removeEventListener('lcu', onLcu));
  document.addEventListener('lcu', onLcu, { signal: pageSignal() });
  return panel;
}

/** Mayhem rows: name, win chance with a bar, and the reason. */
function pickRows(scores: PickScore[], list: ChampionListEntry[], me: number | undefined, href: (id: number) => string, team: number[]): HTMLElement {
  const name = (id: number) => list.find((x) => x.id === id)?.enName ?? String(id);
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
    r.append(who, win, el('div', 'pick-why', pickReason(p, team, name)));
    return [stagger(r, i)];
  }));
  return rows;
}

/** ARAM: the choices in the client's order with «يكمّل» on those that fill a gap, as before T466 (the pick model is measured on Mayhem only). */
function aramRow(choices: number[], s: LcuState, list: ChampionListEntry[], href: (id: number) => string, gaps: ReturnType<typeof teamGaps>): HTMLElement {
  const row = el('div', 'champ-row');
  row.append(...choices.flatMap((id, i) => {
    const c = list.find((x) => x.id === id);
    return c ? [stagger(champLink(c, href(id), fillsGaps(id, gaps) ? 'يكمّل' : '', `champ mini ${id === s.championId ? 'me' : ''}`), i)] : [];
  }));
  return row;
}
