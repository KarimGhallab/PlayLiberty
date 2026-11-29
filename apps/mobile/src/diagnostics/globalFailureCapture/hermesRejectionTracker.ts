import type { RejectionTracker, RejectionTrackingOptions } from './types';

export function enableHermesRejectionTracking(
  options: RejectionTrackingOptions
): boolean {
  const hermes: unknown = Reflect.get(globalThis, 'HermesInternal');

  if (typeof hermes !== 'object' || hermes === null) {
    return false;
  }

  const enable: unknown = Reflect.get(hermes, 'enablePromiseRejectionTracker');

  if (typeof enable !== 'function') {
    return false;
  }

  Reflect.apply(enable, hermes, [options]);

  return true;
}

export const hermesRejectionTracker: RejectionTracker = {
  enable: options => {
    enableHermesRejectionTracking(options);
  }
};
