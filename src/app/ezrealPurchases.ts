export const EZREAL = 81;
export const TEAR = 3070;
export const MANAMUNE = 3004;
export const MURAMANA = 3042;

export function ezrealTearStage(owned: number[], charged: boolean): 'start' | 'charging' | 'ready' | 'complete' {
  const ids = owned.map((id) => id % 10000);
  if (ids.includes(MANAMUNE) || ids.includes(MURAMANA)) return 'complete';
  if (ids.includes(TEAR)) return charged ? 'ready' : 'charging';
  return 'start';
}

export function ezrealNextItems(owned: number[], advised: number[], charged: boolean): number[] {
  const stage = ezrealTearStage(owned, charged);
  if (stage === 'start') return [TEAR];
  const held = new Set(owned.map((id) => id % 10000));
  const next = advised.filter((id) => !held.has(id % 10000));
  if (stage === 'complete') return next.filter((id) => id % 10000 !== MANAMUNE && id % 10000 !== MURAMANA);
  const manamune = next.find((id) => id % 10000 === MANAMUNE);
  const other = next.filter((id) => id % 10000 !== MANAMUNE);
  return stage === 'ready' && manamune !== undefined ? [manamune, ...other] : other;
}

/** T441 (Codex A3): the tree panel's line for Ezreal when the shown build holds Manamune (owner 2026-11-09: «يشتري التير فقط، وبعدها يبني
 *  المناسب حتى تكتمل استاكات التير بعدها يشتريه»); none once Manamune is complete. */
export function ezrealTearHint(stage: 'start' | 'charging' | 'ready' | 'complete'): string | undefined {
  if (stage === 'start') return 'ابدأ بـ Tear of the Goddess وحده، وابنِ الأغراض التالية حتى تكتمل تراكماته، ثم كمّل Manamune.';
  if (stage === 'charging') return 'تراكمات Tear of the Goddess لم تكتمل: ابنِ الغرض التالي، وكمّل Manamune بعد اكتمالها.';
  if (stage === 'ready') return 'اكتملت تراكمات Tear of the Goddess: كمّل Manamune الآن.';
  return undefined;
}
