// The page's one copy of both teams (T861): F7's build, its cards and the teams tab read it. Main keeps the fullest list of a match; the page
// holds main's latest answer for one roster, and drops it when the roster changes (another match, champion, or the match's id read at last).
type Failed = { error: string };
const failed = (r: unknown): r is Failed => typeof r === 'object' && r !== null && 'error' in r;

export class PageTeams<T extends { game?: number; mine: unknown[]; enemy: unknown[] }> {
  key = '';
  teams: T | undefined;
  /** What the last read said, while there are no teams to show. */
  error: string | undefined;
  /** T863: both sides of a running match are not all here yet: a page left open asks again. */
  get missing(): boolean { return this.key !== '' && !(this.teams && this.teams.mine.length >= 5 && this.teams.enemy.length >= 5); }
  private asked = 0;
  private answered = 0;
  /** The roster the page is about. True when it is another one: what was kept is gone. */
  use(key: string): boolean {
    if (key === this.key) return false;
    this.key = key; this.teams = undefined; this.error = undefined;
    return true;
  }
  /** Asks main. True when its answer is now the page's. A failed or empty answer leaves the teams; one asked for another roster, or overtaken by a newer, is dropped. */
  async read(ask: () => Promise<T | null | Failed>, game: number | undefined): Promise<boolean> {
    const key = this.key, run = ++this.asked;
    const got = await ask().catch((e: unknown): Failed => ({ error: e instanceof Error ? e.message : String(e) }));
    if (key !== this.key || run < this.answered) return false;
    this.answered = run;
    this.error = failed(got) ? got.error : undefined;
    if (failed(got) || !got || (got.game !== undefined && got.game !== game)) return false;
    this.teams = got;
    return true;
  }
}
