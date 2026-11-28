import { describe, expect, it, jest } from '@jest/globals';

import { ClientReportKind } from '@playliberty/contracts';

import type { IClientFailureReporter } from '../../failureReporter/types';
import type {
  GlobalErrorUtils,
  GlobalHandler,
  RejectionTracker,
  RejectionTrackingOptions
} from './installGlobalFailureCapture';
import { installGlobalFailureCapture } from './installGlobalFailureCapture';

function reporter(): jest.Mocked<IClientFailureReporter> {
  return { capture: jest.fn(async () => undefined) };
}

function errorUtils(previous: GlobalHandler): {
  value: GlobalErrorUtils;
  setGlobalHandler: jest.Mock<(handler: GlobalHandler) => void>;
} {
  let current = previous;
  const setGlobalHandler = jest.fn((handler: GlobalHandler) => {
    current = handler;
  });
  const value: GlobalErrorUtils = {
    setGlobalHandler,
    getGlobalHandler: () => current
  };

  return { value, setGlobalHandler };
}

function rejectionTracker(): {
  value: RejectionTracker;
  enable: jest.Mock<(options: RejectionTrackingOptions) => void>;
  options(): RejectionTrackingOptions;
} {
  let captured: RejectionTrackingOptions | null = null;
  const enable = jest.fn((options: RejectionTrackingOptions) => {
    captured = options;
  });

  return {
    value: { enable },
    enable,
    options: () => {
      if (captured === null) {
        throw new Error('the rejection tracker was not enabled');
      }

      return captured;
    }
  };
}

describe('installGlobalFailureCapture', () => {
  it('records an uncaught JavaScript error and keeps the previous handler', async () => {
    const capture = reporter();
    const previous = jest.fn();
    const errors = errorUtils(previous);
    const rejections = rejectionTracker();
    let installed: GlobalHandler = () => undefined;
    const set = errors.setGlobalHandler;
    set.mockImplementation(handler => {
      installed = handler;
    });
    installGlobalFailureCapture({
      enabled: true,
      reporter: capture,
      errorUtils: errors.value,
      rejectionTracker: rejections.value
    });

    const error = new Error('uncaught');
    installed(error, true);

    expect(capture.capture).toHaveBeenCalledWith(error, ClientReportKind.Crash);
    expect(previous).toHaveBeenCalledWith(error, true);
  });

  it('records an unhandled rejection as an error report', async () => {
    const capture = reporter();
    const rejections = rejectionTracker();
    installGlobalFailureCapture({
      enabled: true,
      reporter: capture,
      errorUtils: errorUtils(jest.fn()).value,
      rejectionTracker: rejections.value
    });

    const error = new Error('rejected');
    rejections.options().onUnhandled(1, error);

    expect(capture.capture).toHaveBeenCalledWith(error, ClientReportKind.Error);
  });

  it('does nothing in the development build', () => {
    const errors = errorUtils(jest.fn());
    const rejections = rejectionTracker();

    installGlobalFailureCapture({
      enabled: false,
      reporter: reporter(),
      errorUtils: errors.value,
      rejectionTracker: rejections.value
    });

    expect(errors.setGlobalHandler).not.toHaveBeenCalled();
    expect(rejections.enable).not.toHaveBeenCalled();
  });

  it('restores the previous global handler on cleanup', () => {
    const previous = jest.fn();
    const errors = errorUtils(previous);
    const rejections = rejectionTracker();
    const cleanup = installGlobalFailureCapture({
      enabled: true,
      reporter: reporter(),
      errorUtils: errors.value,
      rejectionTracker: rejections.value
    });

    cleanup();

    expect(errors.value.getGlobalHandler()).toBe(previous);
  });
});
