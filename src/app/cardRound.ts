// T404 mini read (owner 2026-12-04 «زر صغير اضغطه يقرا، تتغير معي صفحة التطبيق الاساسية واختار منها»، «اذا سويت رول بصور مره ثانيه خل القارء
// يضيف البطاقات الجديده للمجموع»): one offer round, read from the small button over the game. Each read adds the cards not seen yet in this
// round, up to eight; a pick or a new match or champion starts a new round. Every read is kept in order so the offer log shows the rerolls.

import { MAX_READ } from './cardRead.js';

export interface CardRound {
  game: number;
  championId: number;
  /** The cards on offer this round, in the order first read. */
  ids: number[];
  /** Each read's cards (held cards left out), in the order read: the first offer, then each reroll. */
  reads: number[][];
  /** The cards the last read added. */
  fresh: number[];
  /** Main's stamp for this exact state of the round: a pick names it, so a page drawn from an older state can't pick (Codex review). */
  rev?: number;
  /** The last read was not added: the round already holds MAX_READS reads. */
  full?: boolean;
  /** Cards he added by hand because the read missed them (owner 2026-12-05 «هل يمكنني اضافتها يدويا؟»), in the order added. */
  manual?: number[];
}

/** Main's words when it knows no running match to keep a round for: F7 then reads by itself. */
export const NO_MATCH_READ = 'القراءة أثناء مباراة Mayhem فقط';

/** What F7 shows for main's round: the cards only the window holds (`early`: read before main knew the match, or added by hand) stay in front of it,
 *  and the cards he removed from this offer (`dropped`) stay out. */
export const withEarly = (early: readonly number[], ids: readonly number[], held: readonly number[], dropped: readonly number[] = [], max = MAX_READ): number[] =>
  [...new Set([...early, ...ids])].filter((id) => !held.includes(id) && !dropped.includes(id)).slice(0, max);

interface OfferOf { game: number | undefined; championId: number | undefined }
const differs = (a: number | undefined, b: number | undefined) => a !== undefined && b !== undefined && a !== b;
/** The same match and champion, as far as both are known. */
export const sameOffer = (a: OfferOf, b: OfferOf): boolean => !differs(a.game, b.game) && !differs(a.championId, b.championId);
/** What became of a mark: kept (in main's log, or on the page when there is no log), refused, or lost (the page was redrawn or the match changed first). */
export type MarkEnd = 'kept' | 'refused' | 'lost';
/** F7 clears the offer on the press, before main answers. When the mark was not kept the cards come back, unless something newer (`gen`) or another match took their place. */
export const offerReturns = (end: MarkEnd, at: OfferOf & { gen: number }, now: OfferOf & { gen: number }): boolean => end !== 'kept' && at.gen === now.gen && sameOffer(at, now);
/** F7 took a card from the offer of `offer`; main is at `now` (unknown while the client connection is lost). `ends`: a read still running belongs to that
 *  offer and is dropped. `clear`: the round main keeps is that offer, shown or hidden. An older match's window touches neither. */
export const offerEnded = (round: CardRound | undefined, offer: OfferOf, now: OfferOf): { ends: boolean; clear: boolean } => {
  return {
    ends: sameOffer(offer, now),
    clear: !!round && round.championId === offer.championId && !differs(offer.game, round.game),
  };
};

/** The most reads one round keeps; the offer log accepts the same (one limit in both places, Codex review). */
export const MAX_READS = 12;

/** The round after one read. `hits` are the cards read now (left to right); `held` are the cards he already took. */
export function addRead(round: CardRound | undefined, game: number, championId: number, hits: readonly number[], held: readonly number[], max = MAX_READ): CardRound {
  // A card of the round now held (taken in F7): that offer is over, and this read starts the next round (Codex review 6).
  const same = round && round.game === game && round.championId === championId && !round.ids.some((id) => held.includes(id));
  const ids = same ? [...round.ids] : [];
  const reads = same ? round.reads.map((r) => [...r]) : [];
  const manual = same && round.manual?.length ? { manual: [...round.manual] } : {};
  const seen = [...new Set(hits)].filter((id) => !held.includes(id));
  if (seen.length && reads.length >= MAX_READS) return { game, championId, ids, reads, fresh: [], full: true, ...manual };
  const fresh: number[] = [];
  for (const id of seen) if (!ids.includes(id) && ids.length < max) { ids.push(id); fresh.push(id); }
  // A read keeps only the cards in the round: past eight, the extra cards are not on offer here, so the log never holds a stray id.
  const kept = seen.filter((id) => ids.includes(id));
  if (kept.length) reads.push(kept);
  return { game, championId, ids, reads, fresh, ...manual };
}

/** The round after he adds one card by hand (the read missed it). Starts a round when there is none for this match and champion, or when
 *  a card of the old one is held now. Throws, in the page's words, for a held card, a card already on offer, or a full round. */
export function addManual(round: CardRound | undefined, game: number, championId: number, id: number, held: readonly number[], max = MAX_READ): CardRound {
  if (held.includes(id)) throw new Error('هذه البطاقة عندك');
  const same = round && round.game === game && round.championId === championId && !round.ids.some((c) => held.includes(c));
  const ids = same ? [...round.ids] : [];
  if (ids.includes(id)) throw new Error('البطاقة موجودة في العرض');
  if (ids.length >= max) throw new Error('العرض ممتلئ');
  return { game, championId, ids: [...ids, id], reads: same ? round.reads.map((r) => [...r]) : [], fresh: [], manual: [...(same ? round.manual ?? [] : []), id] };
}
