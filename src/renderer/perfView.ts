// Owner 2026-12-05 «تقييم للاداءي الشخصي ... كم من 100» (preview «اعتمد»): the card after a Mayhem match on the main page, and the small
// number beside each Mayhem match in «حسابي». The number is computed in main (src/app/performance.ts); this file only draws it.
import { PART_NAME, scoreWords, type Performance } from '../app/performance.js';
import { el, icon } from './dom.js';

const tone = (score: number) => (score >= 70 ? 'g' : score >= 40 ? 'm' : 'r');

/** The small coloured number: green 70 and up, yellow 40-69, red below 40. */
export function perfBadge(p: Performance): HTMLElement {
  const b = el('span', `pf-badge ${tone(p.score)}`, String(p.score));
  b.dir = 'ltr';
  b.title = `تقييم أدائك من 100\n${p.parts.map((x) => `${PART_NAME[x.part]}: ${x.pct}${x.counted ? '' : ' (للمعلومة)'}`).join('\n')}`;
  return b;
}

function bar(label: string, pct: number): HTMLElement {
  const row = el('div', 'pf-bar');
  const track = el('div', 'track');
  const fill = el('div', `fill${pct < 40 ? ' low' : ''}`);
  fill.style.width = `${Math.max(2, pct)}%`;
  track.append(fill);
  const n = el('b', '', String(pct)); n.dir = 'ltr';
  row.append(el('span', '', label), track, n);
  return row;
}

/** The card: champion, result, the number, the counted parts, then the side parts for information. */
export function perfCard(p: Performance & { win: boolean }, champion: { name: string; iconUrl: string }, close?: () => void): HTMLElement {
  const card = el('section', 'pf-card');
  const top = el('div', 'pf-top');
  const who = el('div', 'pf-who');
  const name = el('b', 'en', champion.name); name.dir = 'ltr';
  const sub = el('small');
  sub.append(el('span', p.win ? 'win' : 'loss', p.win ? 'فوز' : 'خسارة'), ' · ARAM Mayhem');
  who.append(name, sub);
  const score = el('div', `pf-score ${tone(p.score)}`);
  const big = el('b', '', String(p.score)); big.dir = 'ltr';
  score.append(big, el('small', '', 'من 100'));
  top.append(icon(champion.iconUrl), who, score);
  if (close) {
    const x = el('button', 'pf-close', '✕') as HTMLButtonElement;
    x.type = 'button'; x.title = 'إخفاء';
    x.addEventListener('click', close);
    top.append(x);
  }
  card.append(top);
  const label = el('div', `pf-label ${tone(p.score)}`, `${scoreWords(p.score)}: أفضل من ${p.score}% ممن لعبوا `);
  const en = el('span', '', champion.name); en.dir = 'ltr';
  label.append(en, ` و${p.win ? 'فازوا' : 'خسروا'} مثلك`);
  card.append(label);
  const counted = p.parts.filter((x) => x.counted), side = p.parts.filter((x) => !x.counted);
  const bars = el('div', 'pf-bars');
  for (const x of counted) bars.append(bar(PART_NAME[x.part], x.pct));
  card.append(bars);
  if (side.length) {
    const more = el('div', 'pf-bars side');
    more.append(el('small', 'pf-side', 'دور بطلك'));
    for (const x of side) more.append(bar(PART_NAME[x.part], x.pct));
    card.append(more);
  }
  // Owner 2026-12-05 «الشرح اللي يكون تحت مابيه يظهر»: no explanation line under the card.
  return card;
}
