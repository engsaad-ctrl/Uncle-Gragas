import { expect, it, vi } from 'vitest';
import { cardReadAction, orFallback, readCardsReply } from '../../src/renderer/cardReaderView.js';

it('ignores double presses during a read and unlocks for the next one', async () => {
  const action = cardReadAction();
  let finish!: () => void;
  const read = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
  const draw = vi.fn(), error = vi.fn();
  const pending = action.run(read, draw, error);
  await action.run(read, draw, error);
  expect(action.busy).toBe(true);
  expect(read).toHaveBeenCalledOnce();
  finish();
  await pending;
  expect(action.busy).toBe(false);
  await action.run(async () => {}, draw, error);
  expect(draw).toHaveBeenCalledTimes(4);
  expect(error).not.toHaveBeenCalled();
});

it('recovers from read, fit and initial/final render failures', async () => {
  const action = cardReadAction(), error = vi.fn();
  const read = vi.fn();
  await action.run(read, () => { throw new Error('render'); }, error);
  expect(action.busy).toBe(false);
  expect(read).not.toHaveBeenCalled();
  await action.run(async () => { throw new Error('IPC'); }, vi.fn(), error);
  expect(action.busy).toBe(false);
  expect(error).toHaveBeenCalledTimes(3);
  expect(orFallback(() => { throw new Error('fit'); }, () => 'slots')).toBe('slots');
});

it('gives up waiting on IPC and accepts another press', async () => {
  const action = cardReadAction(), error = vi.fn();
  await action.run(() => readCardsReply(new Promise(() => {}), 5), vi.fn(), error);
  expect(action.busy).toBe(false);
  expect(error).toHaveBeenCalledOnce();
});
