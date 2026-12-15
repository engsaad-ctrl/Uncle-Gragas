/** T481 (owner 2026-12-15 «اعتمد» on the preview, «تمام» for empty slots): the shown build's row on every screen. A held quest that merges
 *  its items (Wooglet's Witchcap, Icathia's Fall, Ultra Hydra) shows them in one red frame with the item they become; each slot the merge
 *  frees is a dashed box after it. Pure grouping here; buildRow draws it for the DOM screens and buildRowHtml for the tree page. */
import { mergeNote, shownSlots, type QuestMerge } from '../app/augmentTree.js';

export type SlotGroup = { kind: 'item'; name: string } | { kind: 'freed'; name: string } | { kind: 'merge'; names: string[]; into: string };

/** The row in buy order (order: the screen's buyOrder): a merge's items form one group where its first item stands. */
export function groupSlots(build: { items: string[]; merged?: QuestMerge[] }, order: (items: string[]) => string[]): SlotGroup[] {
  const slots = shownSlots(build, order), out: SlotGroup[] = [], done = new Set<QuestMerge>();
  for (const s of slots) {
    if (s.freed) out.push({ kind: 'freed', name: s.name });
    else if (!s.merge) out.push({ kind: 'item', name: s.name });
    else if (!done.has(s.merge)) { done.add(s.merge); out.push({ kind: 'merge', names: slots.filter((x) => x.merge === s.merge).map((x) => x.name), into: s.merge.into }); }
  }
  return out;
}

/** The notes under the build, one per merge. */
export const mergeNotes = (build: { items: string[]; merged?: QuestMerge[] }): string[] => (build.merged ?? []).map(mergeNote);

const FREED = 'خانة متحررة';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Fills row with the build's icons (icon: one item's element). */
export function buildRow(row: HTMLElement, build: { items: string[]; merged?: QuestMerge[] }, order: (items: string[]) => string[], icon: (name: string) => HTMLElement): HTMLElement {
  const node = (tag: string, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };
  for (const g of groupSlots(build, order)) {
    if (g.kind === 'item') { row.append(icon(g.name)); continue; }
    if (g.kind === 'freed') { const box = node('div', 'q-freed'); if (g.name) box.append(icon(g.name)); box.append(node('small', 'q-cap', FREED)); row.append(box); continue; }
    const box = node('div', 'q-merge'), parts = node('div', 'q-parts');
    g.names.forEach((n, i) => { if (i) parts.append(node('span', 'q-plus', '+')); parts.append(icon(n)); });
    box.append(parts, node('small', 'q-cap', `= ${g.into}`));
    row.append(box);
  }
  return row;
}

/** The same row as HTML (icon: one item's HTML). */
export function buildRowHtml(build: { items: string[]; merged?: QuestMerge[] }, order: (items: string[]) => string[], icon: (name: string) => string): string {
  return groupSlots(build, order).map((g) => g.kind === 'item' ? icon(g.name)
    : g.kind === 'freed' ? `<span class="q-freed">${g.name ? icon(g.name) : ''}<small class="q-cap">${FREED}</small></span>`
    : `<span class="q-merge"><span class="q-parts">${g.names.map(icon).join('<span class="q-plus">+</span>')}</span><small class="q-cap">= ${esc(g.into)}</small></span>`).join('');
}
