import type { PickScore } from '../ai/champPick.js';
import { CHAMPION_KITS } from '../ai/championKits.js';

const kitOf = new Map(CHAMPION_KITS.map((k) => [k.id, k]));

/**
 * Why a choice sits where it does: strength in our games, what it fills, the ally it did best with; when it adds nothing the team
 * lacks, what the allies already bring (only with 2+ known allies, as the model reads team needs).
 */
export function pickReason(p: PickScore, team: readonly number[], name: (id: number) => string): string {
  const kits = team.flatMap((a) => kitOf.get(a) ?? []), known = kits.length >= 2;
  const front = kits.some((k) => k.traits.includes('frontline'));
  const magicShare = kits.reduce((t, k) => t + (k.damage === 'magic' ? 1 : k.damage === 'physical' ? 0 : 0.5), 0) / (kits.length || 1);
  const out: string[] = [], st = p.own; // T475 (Codex): the champion's own number, so «قوي» is never only «less weak than the others»
  if (st >= 1.5) out.push(`قوي في ألعابنا (⁦+${st.toFixed(1)}⁩)`);
  else if (st <= -1.5) out.push(`أضعف في ألعابنا (⁦−${Math.abs(st).toFixed(1)}⁩)`);
  else if (p.parts.strength >= 1.5) out.push('أقوى من الخيارات الأخرى في ألعابنا');
  else if (p.parts.strength <= -1.5) out.push('أضعف من الخيارات الأخرى في ألعابنا');
  const fills = [...(p.damage === 'magic' ? ['ضرر سحري'] : p.damage === 'physical' ? ['ضرر جسدي'] : []), ...p.fills.filter((f) => !/ضرر (سحري|جسدي)/.test(f))];
  if (fills.length) out.push(`يكمّل: ${fills.slice(0, 2).join('، ')}`);
  else if (p.damage === 'balance') out.push('يحسّن توازن الضرر');
  if (p.partner !== undefined) out.push(`ينسجم مع ${name(p.partner)}`);
  if (!fills.length && !p.damage && p.parts.team <= -1) {
    const k = kitOf.get(p.id);
    if (known && k?.traits.includes('frontline') && front) out.push('فريقك عنده خط أمامي');
    else if (known && k?.damage === 'magic' && magicShare > 0.5) out.push('فريقك أغلبه ضرر سحري');
    else if (known && k?.damage === 'physical' && magicShare < 0.5) out.push('فريقك أغلبه ضرر جسدي');
  }
  // T475 (Codex): «near the average» only when it is; otherwise no reason rather than a false one.
  return out.slice(0, 3).join(' · ') || (Math.abs(p.win - 50) < 1.5 ? 'قريب من متوسط الاختيارات' : '');
}
