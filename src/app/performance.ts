// Owner 2026-12-05 «تقييم للاداءي الشخصي ... كم من 100», «فيه ابطال يصدون وفيه ابطال يعالجون», preview and «اعتمد»: his game against
// players of the same champion whose game ended the same way (win or loss), so his team neither lifts nor sinks the number.
// The number counts kill participation and staying alive (the only parts that told wins from losses for every champion in the collected
// games); damage, absorbing, healing and crowd control are shown beside it, each against the same champion and result, for information.
// Table: src/ai/performanceData.ts (knowledge/performance-2026-12-05/build-perf.mjs).

export type PerfPart = 'ka' | 'deaths' | 'dmg' | 'tank' | 'heal' | 'cc';
export interface PerformanceTable {
  v: number;
  games: number;
  feats: PerfPart[];
  champs: Record<string, {
    /** Weights of kill participation and staying alive (sum 1), their mean and spread over all his games. */
    w: [number, number]; m: [number, number]; s: [number, number];
    /** By result ("1" win, "0" loss): players; each part's rise per enemy frontline champion (`a`, per minute) and the mean enemy
     *  frontline count (`b`), parts being taken back to that mean before comparing; quantiles of the counted number and of each part. */
    r: Partial<Record<'0' | '1', { n: number; a: number[]; b: number; c: number[]; f: number[][] }>>;
  }>;
}
export interface PerfStats {
  durationSec: number; kills: number; deaths: number; assists: number;
  /** Damage to champions; damage taken and mitigated; healing; seconds of crowd control. Undefined when the client left it out. */
  damage?: number; taken?: number; mitigated?: number; heal?: number; cc?: number;
  /** Frontline champions on the enemy team (owner 2026-12-05: tanks raise everyone's damage); unknown reads as the usual count. */
  enemyFront?: number;
}
export interface Performance {
  /** 0-100: the share of players of this champion with the same result that he did better than. */
  score: number;
  /** Players of this champion with the same result in the table. */
  players: number;
  /** Each part against the same players (0-100); `counted` parts make the number. Parts the client left out, or that every player
   *  of this champion has the same (no crowd control in his kit), are not shown. */
  parts: { part: PerfPart; pct: number; counted: boolean }[];
}

/** The number for the match that just ended, as main sends it to the app's main page. */
export type LastPerformance = Performance & { gameId: number; championId: number; win: boolean; durationSec: number; at: number };

/** Games shorter than this are left out of the table (early surrenders), and get no number. */
export const MIN_GAME_SEC = 600;

/** Where `v` stands among the quantiles `q` (ascending), 0-100, read between the two nearest points. */
export function standing(q: readonly number[], v: number): number {
  const last = q.length - 1;
  if (last < 1 || !Number.isFinite(v)) return 50;
  if (v < q[0]!) return 0;
  if (v > q[last]!) return 100;
  // The last point at or below v.
  let lo = 0;
  while (lo < last && q[lo + 1]! <= v) lo++;
  // A value equal to a run of tied points (many players with no deaths, say) stands in the middle of the run.
  if (v === q[lo]) {
    let first = lo;
    while (first > 0 && q[first - 1] === v) first--;
    return Math.round((100 * (first + lo)) / 2 / last);
  }
  return Math.round((100 * (lo + (v - q[lo]!) / (q[lo + 1]! - q[lo]!))) / last);
}

export function performanceOf(table: PerformanceTable, championId: number, win: boolean, s: PerfStats): Performance | undefined {
  const c = table.champs[String(championId)];
  const r = c?.r[win ? '1' : '0'];
  if (!c || !r || !(s.durationSec >= MIN_GAME_SEC)) return undefined;
  const min = s.durationSec / 60;
  const has = (x: number | undefined) => typeof x === 'number' && Number.isFinite(x);
  // Every part taken back to the usual enemy: against more tanks than usual all of them rise (owner 2026-12-05).
  const front = has(s.enemyFront) ? s.enemyFront! : r.b;
  const back = (part: PerfPart, v: number | undefined) => (v === undefined ? undefined : v - (r.a[table.feats.indexOf(part)] ?? 0) * (front - r.b));
  const values: Record<PerfPart, number | undefined> = {
    ka: back('ka', (s.kills + s.assists) / min),
    deaths: back('deaths', -s.deaths / min),
    dmg: back('dmg', has(s.damage) && s.damage! > 0 ? s.damage! / min : undefined),
    tank: back('tank', has(s.taken) ? (s.taken! + (has(s.mitigated) ? s.mitigated! : 0)) / min : undefined),
    heal: back('heal', has(s.heal) ? s.heal! / min : undefined),
    cc: back('cc', has(s.cc) ? s.cc! / min : undefined),
  };
  const counted = ((values.ka! - c.m[0]) / c.s[0]) * c.w[0] + ((values.deaths! - c.m[1]) / c.s[1]) * c.w[1];
  const parts = table.feats.flatMap((part, j) => {
    const q = r.f[j], v = values[part];
    if (!q || v === undefined || q[0] === q[q.length - 1]) return [];
    return [{ part, pct: standing(q, v), counted: part === 'ka' || part === 'deaths' }];
  });
  return { score: standing(r.c, counted), players: r.n, parts };
}

/** The words for each part on the page. */
export const PART_NAME: Record<PerfPart, string> = {
  ka: 'المشاركة في القتل', deaths: 'قلة الموت', dmg: 'الضرر على الأبطال', tank: 'التحمّل والصد', heal: 'العلاج', cc: 'التحكم بالخصوم',
};

/** The line under the number. */
export function scoreWords(score: number): string {
  return score >= 85 ? 'أداء ممتاز' : score >= 70 ? 'أداء قوي' : score >= 40 ? 'أداء عادي' : score >= 20 ? 'أداء ضعيف' : 'أداء ضعيف جداً';
}

/** ARAM Mayhem as the client reports it: the table is built from Mayhem games only. */
export const isMayhemMatch = (m: { queueId: number; gameMode: string }) => m.queueId === 2400 || m.gameMode === 'KIWI';
