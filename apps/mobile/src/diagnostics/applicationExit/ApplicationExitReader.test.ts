import { describe, expect, it, jest } from '@jest/globals';

import type {
  ApplicationExitNativeModule,
  NativeApplicationExit
} from '../../../modules/application-exit/src/index';

import { ApplicationExitReader } from './ApplicationExitReader';

const EXIT: NativeApplicationExit = {
  reason: 'REASON_ANR',
  timestamp: Date.parse('2026-11-27T09:59:00.000Z'),
  description: 'Input dispatching timed out',
  trace: 'main thread blocked'
};

function module(
  exit: NativeApplicationExit | null
): jest.Mocked<ApplicationExitNativeModule> {
  return {
    getLastExit: jest.fn(() => exit),
    acknowledgeExit: jest.fn(),
    getAbi: jest.fn(() => 'arm64-v8a')
  };
}

describe('ApplicationExitReader', () => {
  it('reads one exit, maps it to the contract and acknowledges it once', () => {
    const native = module(EXIT);
    const reader = new ApplicationExitReader(native);

    const first = reader.peek();
    const second = reader.peek();

    expect(first).toEqual({
      reason: 'REASON_ANR',
      timestamp: '2026-11-27T09:59:00.000Z',
      description: 'Input dispatching timed out',
      trace: 'main thread blocked'
    });
    expect(second).toBe(first);
    expect(native.getLastExit).toHaveBeenCalledTimes(1);

    if (first === null) {
      throw new Error('the exit was not read');
    }

    reader.acknowledge(first);

    expect(native.acknowledgeExit).toHaveBeenCalledWith(EXIT.timestamp);
    expect(reader.peek()).toBeNull();
  });

  it('answers the ABI and tolerates a missing native module', () => {
    expect(new ApplicationExitReader(module(null)).abi()).toBe('arm64-v8a');
    expect(new ApplicationExitReader(null).abi()).toBeNull();
    expect(new ApplicationExitReader(null).peek()).toBeNull();
  });

  it('does not report a clean exit', () => {
    expect(new ApplicationExitReader(module(null)).peek()).toBeNull();
  });
});
