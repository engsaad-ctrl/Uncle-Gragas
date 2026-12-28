import { withDeadline } from '../app/cardRead.js';
import { NO_MATCH_READ } from '../app/cardRound.js';

export function orFallback<T>(render: () => T, fallback: () => T): T {
  try {
    return render();
  } catch {
    return fallback();
  }
}

export function cardReadAction() {
  let busy = false;
  return {
    get busy() { return busy; },
    async run(read: () => Promise<void>, draw: () => void, onError: () => void) {
      if (busy) return;
      busy = true;
      try {
        draw();
        await read();
      } catch {
        onError();
      } finally {
        busy = false;
        orFallback(draw, onError);
      }
    },
  };
}

/** Owner 2026-12-28 («اذا سويت رول وسويت سكرين شوت البرنامج مايحتفظ بالبطايق القديمه»): the window's read button reads into main's round, like the
 *  small button, so a roll adds to the cards read before. Its own read is left for the time main knows no match yet (refused before any picture). */
export async function readForWindow<R extends object, W>(shared: () => Promise<R | { error: string }>, own: () => Promise<W>): Promise<{ from: 'round'; reply: R | { error: string } } | { from: 'window'; reply: W }> {
  const reply = await shared();
  return 'error' in reply && reply.error === NO_MATCH_READ ? { from: 'window', reply: await own() } : { from: 'round', reply };
}

export const readCardsReply = <T>(read: Promise<T>, ms = 7000): Promise<T> =>
  withDeadline(read, ms, 'انتهت مهلة قراءة البطاقات. أعد المحاولة.');
