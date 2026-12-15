import { describe, expect, it } from 'vitest';
import { pickScores } from '../../src/ai/champPick.js';
import { pickReason } from '../../src/renderer/pickReason.js';

const name = (id: number) => ({ 1: 'Annie', 103: 'Ahri', 40: 'Janna', 12: 'Alistar' } as Record<number, string>)[id] ?? String(id);
const reasonOf = (choices: number[], allies: number[], id: number) => pickReason(pickScores(choices, allies).find((p) => p.id === id)!, allies.filter((a) => !choices.includes(a)), name);

// T466 panel (owner «اعتمد» 2026-12-14), T475 Codex fixes: every reason is a true statement.
describe('pickReason', () => {
  const choices = [875, 51, 22, 99, 54], allies = [1, 103, 40, 12];
  it('the preview team: Sett strong and brings physical damage, Lux pairs with Ahri, Malphite weaker with a frontline already there', () => {
    expect(reasonOf(choices, allies, 875)).toBe('قوي في ألعابنا (⁦+6.2⁩) · يكمّل: ضرر جسدي');
    expect(reasonOf(choices, allies, 99)).toBe('ينسجم مع Ahri · فريقك أغلبه ضرر سحري');
    expect(reasonOf(choices, allies, 54)).toBe('أضعف في ألعابنا (⁦−2.7⁩) · فريقك عنده خط أمامي');
  });
  it('«strong» is the champion\'s own number; a lead over weak choices is said as a lead', () => {
    const s = pickScores([134, 7], [1]), syndra = s.find((p) => p.id === 134)!;
    expect(Math.abs(syndra.own)).toBeLessThan(1.5);
    expect(pickReason(syndra, [1], name)).toBe('أقوى من الخيارات الأخرى في ألعابنا');
  });
  it('says nothing about what the allies bring with fewer than two known allies', () => {
    for (const id of choices) expect(reasonOf(choices, [103], id)).not.toContain('فريقك');
  });
  it('«near the average» only when the chance is near 50', () => {
    for (const p of pickScores(choices, allies)) if (pickReason(p, allies, name).includes('قريب من متوسط')) expect(Math.abs(p.win - 50)).toBeLessThan(1.5);
  });
});
