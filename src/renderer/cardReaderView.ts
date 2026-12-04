import { withDeadline } from '../app/cardRead.js';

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

export const readCardsReply = <T>(read: Promise<T>, ms = 7000): Promise<T> =>
  withDeadline(read, ms, 'انتهت مهلة قراءة البطاقات. أعد المحاولة.');
