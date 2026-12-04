// T404 (owner 2026-12-04 «ابني قارئ البطايق بتصوير الشاشة … سريع ويحتوي على 8 خانات … ويكون دقيق»):
// the words Windows read from a screenshot of the game, turned into the augments on offer, left to right.
// Pure: no screen, no OCR here, so the matching is tested on its own.

/** One word as the OCR returned it, in the screenshot's pixels. */
export interface OcrWord { t: string; x: number; y: number; w: number; h: number }
/** One OCR line: its words in reading order. Cards side by side can come back as one line. */
export interface OcrLine { words: OcrWord[] }
export interface CardHit { id: number; text: string; score: number; x: number; y: number }

/** Up to eight cards on screen at once. */
export const MAX_READ = 8;
/** Below this likeness a piece of text is not taken for a card's name (1 = the same letters). */
export const MIN_SCORE = 0.84;
const CATEGORIES = new Set(['damage', 'utility', 'speed', 'general', 'resilience', 'tank', 'healing']);

export interface CardLayout {
  /** OCR pixels per original game height, and the crop's offset from the game top. */
  gameHeight: number;
  top: number;
  /** Game centre in OCR pixels relative to the cropped band. */
  centerX: number;
}

export const normalizeName = (s: string) =>
  s.toLowerCase().replace(/[’‘`]/g, "'").replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** 1 − edit distance / longer length. */
export function likeness(a: string, b: string): number {
  if (a === b) return 1;
  const n = a.length, m = b.length;
  if (!n || !m) return 0;
  // Lengths far apart can never reach MIN_SCORE: skip the table.
  if (Math.abs(n - m) / Math.max(n, m) > 1 - MIN_SCORE) return 0;
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur = [i];
    for (let j = 1; j <= m; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[m] / Math.max(n, m);
}

interface Piece { text: string; x: number; y: number; r: number; b: number; h: number }

/** A line split where the gap between two words is wider than a space: the cards' names sit in separate columns. */
export function splitColumns(lines: OcrLine[]): Piece[] {
  const out: Piece[] = [];
  for (const line of lines) {
    let cur: OcrWord[] = [];
    const flush = () => {
      if (!cur.length) return;
      const x = Math.min(...cur.map((w) => w.x)), y = Math.min(...cur.map((w) => w.y));
      const r = Math.max(...cur.map((w) => w.x + w.w)), b = Math.max(...cur.map((w) => w.y + w.h));
      out.push({ text: cur.map((w) => w.t).join(' '), x, y, r, b, h: Math.max(...cur.map((w) => w.h)) });
      cur = [];
    };
    for (const w of line.words) {
      const last = cur[cur.length - 1];
      if (last && w.x - (last.x + last.w) > 1.6 * Math.max(last.h, w.h)) flush();
      cur.push(w);
    }
    flush();
  }
  return out;
}

/** The pieces to compare with the names: each piece, and each piece joined with the one just under it (a name on two lines). */
function candidates(pieces: Piece[]): (Piece & { parts: number[] })[] {
  const out = pieces.map((p, i) => ({ ...p, parts: [i] }));
  pieces.forEach((p, i) => pieces.forEach((q, j) => {
    if (i === j) return;
    const below = q.y > p.y && q.y - p.b < 0.9 * p.h;
    const sameColumn = Math.abs((q.x + q.r) / 2 - (p.x + p.r) / 2) < 0.6 * Math.max(p.r - p.x, q.r - q.x);
    if (below && sameColumn) out.push({ text: `${p.text} ${q.text}`, x: Math.min(p.x, q.x), y: p.y, r: Math.max(p.r, q.r), b: q.b, h: p.h, parts: [i, j] });
  }));
  return out;
}

/**
 * The cards whose English names are on the screenshot, left to right (then top to bottom), at most eight.
 * Each name and each piece of text is used once, the likest pairs first. `list` is the champion's own pool,
 * so a name with two cards (the Mayhem twin and the other) resolves to the one he can be offered.
 */
export function matchCards(lines: OcrLine[], list: readonly { id: number; enName: string }[], max = MAX_READ, layout?: CardLayout): CardHit[] {
  // The band is read in overlapping strips: a line read twice (same words, same place) counts once.
  const pieces = splitColumns(lines).filter((p, i, all) => !all.slice(0, i).some((q) => q.text === p.text && Math.abs(q.x - p.x) < p.h && Math.abs(q.y - p.y) < p.h));
  const spans = candidates(pieces);
  if (layout) {
    pieces.forEach((p, i) => pieces.forEach((q, j) => {
      // OCR can split an obscured title into two pieces on the same baseline.
      if (Math.abs(p.y - q.y) > 0.35 * p.h || q.x < p.r || q.x - p.r > 4 * p.h) return;
      spans.push({ ...p, text: p.text + ' ' + q.text, r: q.r, b: Math.max(p.b, q.b), parts: [i, j] });
    }));
  }
  const cands = spans.map((c) => ({ ...c, norm: normalizeName(c.text) })).filter((c) => c.norm.length >= 3);
  const isTitle = (p: Piece) => {
    if (!layout) return true;
    // No fixed screen height for titles: a zoomed or rescaled offer moves them (held-out frame 2026-12-04, title at 0.45).
    // A name must still be title-sized and, below, carry a category label or sit in a centred row of three (the checks below).
    return p.h >= 0.011 * layout.gameHeight;
  };
  const names = new Map<string, number>();
  for (const a of list) { const n = normalizeName(a.enName); if (n && !names.has(n)) names.set(n, a.id); }
  const pairs: { id: number; c: number; score: number }[] = [];
  cands.forEach((c, ci) => {
    if (!isTitle(c) || CATEGORIES.has(c.norm)) return;
    for (const [n, id] of names) {
      const score = likeness(c.norm, n);
      if (score >= (n.length <= 8 ? 1 : MIN_SCORE) - Number.EPSILON) pairs.push({ id, c: ci, score });
    }
  });
  if (layout) {
    const { gameHeight } = layout;
    const categories = pieces.filter((p) => CATEGORIES.has(normalizeName(p.text)));
    const center = (p: Piece) => (p.x + p.r) / 2;
    const anchors = pairs.filter(({ c }) => {
      const p = cands[c];
      return categories.some((q) => q.y - p.b >= 0.004 * gameHeight && q.y - p.b <= 0.036 * gameHeight &&
        Math.abs(center(p) - center(q)) <= 0.035 * gameHeight);
    });
    // One legible category can corroborate its row even when other cards' labels were lost by OCR.
    // A title is before the category and body. HUD/chat elsewhere and uncorroborated rows stay out.
    const sameRow = (p: Piece, q: Piece) => Math.abs(p.y - q.y) <= 0.009 * gameHeight;
    const withBody = pairs.filter(({ c }) => {
      const p = cands[c];
      return pieces.some((q) => q.y - p.b >= 0.038 * gameHeight && q.y - p.b <= 0.12 * gameHeight &&
        q.h <= p.h && q.text.trim().split(/\s+/).length >= 3 &&
        q.x - 0.07 * gameHeight < center(p) && q.r + 0.07 * gameHeight > center(p));
    });
    const supported = pairs.filter(({ c, id }) => {
      const p = cands[c];
      if (anchors.some((a) => sameRow(p, cands[a.c]))) return true;
      // A three-card row can survive missing labels and partial descriptions if the
      // three titles are centered and evenly spaced as a group.
      const row = pairs.filter((a) => sameRow(p, cands[a.c]));
      const middle = row.filter((a) => Math.abs(center(cands[a.c]) - layout.centerX) <= 0.05 * gameHeight);
      const plausible = middle.some((m) => row.some((l) => row.some((r) => {
        const a = center(cands[l.c]), b = center(cands[m.c]), d = center(cands[r.c]);
        return l.id !== m.id && l.id !== r.id && m.id !== r.id && (l.id === id || m.id === id || r.id === id) &&
          b - a >= 0.23 * gameHeight && d - b >= 0.23 * gameHeight && Math.abs((b - a) - (d - b)) <= 0.04 * gameHeight &&
          withBody.some((other) => [l.id, m.id, r.id].includes(other.id) && sameRow(cands[other.c], p));
      })));
      return plausible;
    });
    pairs.length = 0;
    pairs.push(...supported);
  }
  pairs.sort((a, b) => b.score - a.score || cands[b.c].parts.length - cands[a.c].parts.length);
  const usedPiece = new Set<number>(), usedId = new Set<number>();
  const hits: CardHit[] = [];
  for (const p of pairs) {
    const c = cands[p.c];
    if (usedId.has(p.id) || c.parts.some((i) => usedPiece.has(i))) continue;
    usedId.add(p.id); c.parts.forEach((i) => usedPiece.add(i));
    hits.push({ id: p.id, text: c.text, score: Math.round(p.score * 100) / 100, x: c.x, y: c.y });
  }
  // Rows first when they are clearly apart, then left to right.
  const rowH = Math.max(1, ...cands.map((c) => c.h)) * 3;
  hits.sort((a, b) => (Math.abs(a.y - b.y) > rowH ? a.y - b.y : a.x - b.x));
  return hits.slice(0, max);
}

export function withDeadline<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([work, deadline]).finally(() => clearTimeout(timer));
}
