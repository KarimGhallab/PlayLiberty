import { describe, expect, it } from 'vitest';

import { recordingLogger } from '../../../../app/testing/recordingLogger.js';

import { createListingGate } from './listingGate.js';

async function nextTurn(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setImmediate(resolve);
  await promise;
}

describe('createListingGate', () => {
  it('admits two operations and makes the third wait for a free slot', async () => {
    const gate = createListingGate({
      concurrency: 2,
      logger: recordingLogger().logger
    });
    const releaseFirst = Promise.withResolvers<void>();
    const releaseSecond = Promise.withResolvers<void>();
    const started: string[] = [];

    const first = gate.withListingSlot(async () => {
      started.push('first');
      await releaseFirst.promise;
    });
    const second = gate.withListingSlot(async () => {
      started.push('second');
      await releaseSecond.promise;
    });

    await nextTurn();
    expect(started).toEqual(['first', 'second']);

    let thirdStarted = false;
    const third = gate.withListingSlot(async () => {
      thirdStarted = true;
    });
    await nextTurn();
    expect(thirdStarted).toBe(false);

    releaseFirst.resolve();
    await first;
    await third;
    expect(thirdStarted).toBe(true);

    releaseSecond.resolve();
    await second;
  });

  it('starts waiters in FIFO order', async () => {
    const gate = createListingGate({
      concurrency: 1,
      logger: recordingLogger().logger
    });
    const releaseFirst = Promise.withResolvers<void>();
    const order: string[] = [];

    const first = gate.withListingSlot(async () => {
      order.push('first');
      await releaseFirst.promise;
    });
    const second = gate.withListingSlot(async () => {
      order.push('second');
    });
    const third = gate.withListingSlot(async () => {
      order.push('third');
    });

    await nextTurn();
    expect(order).toEqual(['first']);

    releaseFirst.resolve();
    await Promise.all([first, second, third]);
    expect(order).toEqual(['first', 'second', 'third']);
  });

  it('releases the slot when the operation throws', async () => {
    const gate = createListingGate({
      concurrency: 1,
      logger: recordingLogger().logger
    });

    await expect(
      gate.withListingSlot(async () => {
        throw new Error('the read failed');
      })
    ).rejects.toThrow('the read failed');

    let ran = false;
    await gate.withListingSlot(async () => {
      ran = true;
    });
    expect(ran).toBe(true);
  });

  it('logs one line with the depth for each full enqueue and no timing', async () => {
    const { logger, lines } = recordingLogger();
    const gate = createListingGate({ concurrency: 1, logger });
    const releaseFirst = Promise.withResolvers<void>();

    const first = gate.withListingSlot(async () => {
      await releaseFirst.promise;
    });
    const second = gate.withListingSlot(async () => undefined);
    const third = gate.withListingSlot(async () => undefined);

    releaseFirst.resolve();
    await Promise.all([first, second, third]);

    const queued = lines.filter(line => line.message === 'listing queued');
    expect(queued).toEqual([
      { level: 'info', message: 'listing queued', depth: 1 },
      { level: 'info', message: 'listing queued', depth: 2 }
    ]);
  });

  it('holds the slot through a failed attempt and its retry', async () => {
    const gate = createListingGate({
      concurrency: 1,
      logger: recordingLogger().logger
    });
    const retrying = Promise.withResolvers<void>();
    const retryGate = Promise.withResolvers<void>();
    let secondStarted = false;

    const first = gate.withListingSlot(async () => {
      try {
        await Promise.reject(new Error('the exit failed'));
      } catch {
        // The recovery switch moved to another exit and retried.
      }

      retrying.resolve();
      await retryGate.promise;
    });
    const second = gate.withListingSlot(async () => {
      secondStarted = true;
    });

    await retrying.promise;
    expect(secondStarted).toBe(false);

    retryGate.resolve();
    await Promise.all([first, second]);
    expect(secondStarted).toBe(true);
  });
});
