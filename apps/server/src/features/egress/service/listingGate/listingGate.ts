import type { FastifyBaseLogger } from 'fastify';

import type { ListingGate } from '../../../../shared/listingGate.js';

export interface ListingGateOptions {
  concurrency: number;
  logger: FastifyBaseLogger;
}

type Release = () => void;

/* One in-process FIFO gate: at most `concurrency` operations hold a slot.
 * A waiter inherits the freed slot, so no later caller jumps the queue. */
export function createListingGate(options: ListingGateOptions): ListingGate {
  let active = 0;
  const waiting: Array<(release: Release) => void> = [];

  const releaseSlot = (): void => {
    const next = waiting.shift();

    /* Passing the slot on without lowering the count keeps a fresh caller from
     * slipping in between the release and the waiter's start. */
    if (next !== undefined) {
      next(releaseSlot);
      return;
    }

    active -= 1;
  };

  const acquire = (): Promise<Release> => {
    if (active < options.concurrency) {
      active += 1;
      return Promise.resolve(releaseSlot);
    }

    /* The build's lib target predates `Promise.withResolvers`. */
    const granted = new Promise<Release>(resolve => {
      waiting.push(resolve);
    });
    options.logger.info({ depth: waiting.length }, 'listing queued');

    return granted;
  };

  return {
    async withListingSlot<Result>(
      operation: () => Promise<Result>
    ): Promise<Result> {
      const release = await acquire();

      try {
        return await operation();
      } finally {
        release();
      }
    }
  };
}
