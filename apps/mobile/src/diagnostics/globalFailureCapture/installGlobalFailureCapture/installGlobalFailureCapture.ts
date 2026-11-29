import { ClientReportKind } from '@playliberty/contracts';

import { hermesRejectionTracker } from '../hermesRejectionTracker';
import type {
  GlobalHandler,
  InstallGlobalFailureCaptureOptions
} from '../types';

/* Failures outside the render path: an uncaught JavaScript error and an
 * unhandled rejection. The previous global handler still runs. */
export function installGlobalFailureCapture(
  options: InstallGlobalFailureCaptureOptions
): () => void {
  if (!options.enabled) {
    return () => undefined;
  }

  const errorUtils =
    options.errorUtils ??
    (typeof ErrorUtils === 'undefined' ? null : ErrorUtils);
  let previous: GlobalHandler | null = null;

  if (errorUtils !== null) {
    previous = errorUtils.getGlobalHandler();

    errorUtils.setGlobalHandler((error, isFatal) => {
      void options.reporter.capture(error, ClientReportKind.Crash);
      previous?.(error, isFatal);
    });
  }

  const tracker = options.rejectionTracker ?? hermesRejectionTracker;
  tracker.enable({
    allRejections: true,
    onUnhandled: (_id, error) => {
      void options.reporter.capture(error, ClientReportKind.Error);
    }
  });

  return () => {
    if (errorUtils !== null && previous !== null) {
      errorUtils.setGlobalHandler(previous);
    }
  };
}
