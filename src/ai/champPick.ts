// T466 (owner 2026-12-14 «حسن اختيار البطل بالبداية بحيث يكمل الفريق من جميع النواحي»): a champion pick's worth to the team, from our own
// Mayhem games (knowledge/codex-claude/T466-champ-pick/pick-model.mjs, RESULTS.md). Team win ~ logistic on: each champion's own strength,
// what the team has (damage balance, a frontline, peel, poke, area damage... from the champions' kits) and how each pair of teammates did
// together. On 27,775 held-out games it beat the outside strength + damage balance the panel used (log loss gain 0.0066, 95% 0.0053 to 0.0080).
import { CHAMPION_KITS } from './championKits.js';
import { CHAMP_PICK } from './champPickData.js';

/** Kit traits the model counts: x1 = the team has one, xn = how many (up to 3). Same order and names as pick-model.mjs. */
export const PICK_TRAITS = ['peel', 'poke', 'aoe', 'burst', 'dive', 'kite', 'sustained', 'execute', 'single_target', 'stealth', 'summons'] as const;
const kitOf = new Map(CHAMPION_KITS.map((k) => [k.id, k]));
const magic = (id: number) => { const d = kitOf.get(id)?.damage; return d === 'magic' ? 1 : d === 'mixed' ? 0.5 : d === 'physical' ? 0 : 0.5; };
const has = (id: number, t: string) => !!kitOf.get(id)?.traits.includes(t as never);

/** The team's features as the model reads them. */
export function teamFeatures(team: readonly number[]): Record<string, number> {
  const m = team.reduce((s, id) => s + magic(id), 0), n = (t: string) => team.filter((id) => has(id, t)).length, front = n('frontline');
  const f: Record<string, number> = { bal: Math.min(m, team.length - m), front1: front >= 1 ? 1 : 0, front2: front >= 2 ? 1 : 0, front3: front >= 3 ? 1 : 0 };
  for (const t of PICK_TRAITS) { f[t + '1'] = n(t) >= 1 ? 1 : 0; f[t + 'n'] = Math.min(n(t), 3); }
  return f;
}
const needsOf = (team: readonly number[]) => Object.entries(teamFeatures(team)).reduce((s, [k, v]) => s + (CHAMP_PICK.w[k] ?? 0) * v, 0);
const pair = (a: number, b: number) => CHAMP_PICK.syn[a < b ? `${a}|${b}` : `${b}|${a}`] ?? 0;

/** What a pick adds to the team, by name: the parts with a positive weight it switches on. */
const NEED_AR: Record<string, string> = { front1: 'خط أمامي', peel1: 'حماية للحامل', poke1: 'ضرر من بعيد', aoe1: 'ضرر جماعي', dive1: 'اقتحام', kite1: 'قتال من مسافة', sustained1: 'ضرر مستمر', summons1: 'استدعاء' };

export interface PickScore {
  id: number;
  /** Estimated win chance against a lineup at the choices' mean (50 = that lineup): the logistic of the summed parts. T475 (Codex): not 50 + points. */
  win: number;
  /** The champion's own strength in our games, in win points against an average champion (not centered on the choices). */
  own: number;
  /** Win points (25 per log-odds unit) against the choices' mean: the champion's own strength, what it adds to the team, its pairs with allies. */
  parts: { strength: number; team: number; pairs: number };
  /** Team needs this pick fills that the allies lack (Arabic labels). */
  fills: string[];
  /** The ally this champion did best with, when that pair is worth at least half a point. */
  partner?: number;
  /** The kind of damage this pick brings that the allies have less of; balance when it evens an even team (a mixed kit). */
  damage?: 'magic' | 'physical' | 'balance';
}

/** Each choice's worth with the known allies, best first. Allies that are also choices (the player's own slot) are left out of the team. */
export function pickScores(choices: readonly number[], allies: readonly number[]): PickScore[] {
  const team = allies.filter((a) => !choices.includes(a));
  const base = teamFeatures(team), baseNeeds = needsOf(team);
  const raw = choices.map((id) => {
    const t = [...team, id], f = teamFeatures(t);
    const strength = CHAMP_PICK.own[String(id)] ?? 0, needs = needsOf(t) - baseNeeds;
    const pairs = team.map((a) => [a, pair(id, a)] as const), pairSum = pairs.reduce((s, [, v]) => s + v, 0);
    const best = [...pairs].sort((x, y) => y[1] - x[1])[0];
    const fills = team.length >= 2 ? Object.keys(NEED_AR).filter((k) => !base[k] && f[k] && (CHAMP_PICK.w[k] ?? 0) > 0).map((k) => NEED_AR[k]!) : [];
    const mBefore = team.reduce((s, a) => s + magic(a), 0), damage = team.length >= 2 && f.bal! > base.bal! ? (mBefore < team.length / 2 ? 'magic' as const : mBefore > team.length / 2 ? 'physical' as const : 'balance' as const) : undefined;
    return { id, strength, needs, pairSum, fills, damage, partner: best && 25 * best[1] >= 0.5 ? best[0] : undefined };
  });
  const mean = (g: (r: (typeof raw)[number]) => number) => raw.reduce((s, r) => s + g(r), 0) / (raw.length || 1);
  const ms = mean((r) => r.strength), mn = mean((r) => r.needs), mp = mean((r) => r.pairSum);
  return raw.map((r) => {
    const parts = { strength: 25 * (r.strength - ms), team: 25 * (r.needs - mn), pairs: 25 * (r.pairSum - mp) };
    const pts = parts.strength + parts.team + parts.pairs;
    return { id: r.id, win: 100 / (1 + Math.exp(-pts / 25)), own: 25 * r.strength, parts, fills: r.fills, ...(r.partner !== undefined ? { partner: r.partner } : {}), ...(r.damage ? { damage: r.damage } : {}) };
  }).sort((a, b) => b.win - a.win);
}
