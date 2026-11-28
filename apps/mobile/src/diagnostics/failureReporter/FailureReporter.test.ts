import { describe, expect, it, jest } from '@jest/globals';

import {
  ClientBreadcrumbKind,
  type ClientReport,
  ClientReportKind,
  type ClientReportNativeExit
} from '@playliberty/contracts';

import { FailureReporter } from './FailureReporter';
import type { FailureReporterOptions } from './types';

const INSTALL_ID = '22222222-2222-4222-8222-222222222222';
const REPORT_ID = '11111111-1111-4111-8111-111111111111';
const NATIVE_EXIT: ClientReportNativeExit = {
  reason: 'REASON_CRASH_NATIVE',
  timestamp: '2026-11-27T09:59:00.000Z',
  description: 'native crash',
  trace: 'backtrace'
};

function harness(overrides: Partial<FailureReporterOptions> = {}): {
  reporter: FailureReporter;
  reports: ClientReport[];
  acknowledge: jest.Mock<(exit: ClientReportNativeExit) => void>;
  upload: jest.Mock<() => Promise<void>>;
} {
  const reports: ClientReport[] = [];
  const acknowledge = jest.fn<(exit: ClientReportNativeExit) => void>();
  const upload = jest.fn(async () => undefined);
  const options: FailureReporterOptions = {
    enabled: true,
    store: {
      save: async report => {
        reports.push(report);
      }
    },
    installId: async () => INSTALL_ID,
    deviceFacts: () => ({
      appVersion: '1.2.3',
      versionCode: 1_002_003,
      platform: 'android',
      osVersion: '14',
      deviceModel: 'Pixel 8',
      deviceBrand: 'Google',
      abi: 'arm64-v8a'
    }),
    route: () => '/playlists/[playlistId]',
    player: () => ({
      trackId: 'track-1',
      positionSeconds: 12,
      durationSeconds: 180,
      playing: true,
      queueLength: 4
    }),
    breadcrumbs: () => [
      {
        timestamp: '2026-11-27T09:59:30.000Z',
        kind: ClientBreadcrumbKind.ApiFailure,
        label: 'GET /api/v1/tracks',
        status: 503,
        requestId: 'request-9'
      }
    ],
    requestIds: () => [{ requestId: 'request-9', status: 503 }],
    nativeExit: () => NATIVE_EXIT,
    acknowledgeNativeExit: acknowledge,
    now: () => Date.parse('2026-11-27T10:00:00.000Z'),
    createId: () => REPORT_ID,
    upload,
    ...overrides
  };

  return {
    reporter: new FailureReporter(options),
    reports,
    acknowledge,
    upload
  };
}

describe('FailureReporter', () => {
  it('builds, stores and uploads one crash report with the native exit', async () => {
    const { reporter, reports, acknowledge, upload } = harness();

    await reporter.capture(new Error('boom'), ClientReportKind.Crash);

    expect(reports).toHaveLength(1);
    const report = reports[0];

    expect(report).toBeDefined();
    expect(report).toMatchObject({
      id: REPORT_ID,
      installId: INSTALL_ID,
      kind: ClientReportKind.Crash,
      abi: 'arm64-v8a',
      route: '/playlists/[playlistId]',
      capturedAt: '2026-11-27T10:00:00.000Z',
      requestIds: [{ requestId: 'request-9', status: 503 }],
      nativeExit: NATIVE_EXIT
    });
    expect(report?.stack).toContain('boom');
    expect(acknowledge).toHaveBeenCalledWith(NATIVE_EXIT);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('does nothing in the development build', async () => {
    const { reporter, reports, upload } = harness({ enabled: false });

    await reporter.capture(new Error('boom'), ClientReportKind.Crash);

    expect(reports).toEqual([]);
    expect(upload).not.toHaveBeenCalled();
  });

  it('turns a rejected value into an error report', async () => {
    const { reporter, reports } = harness({ nativeExit: () => null });

    await reporter.capture('offline', ClientReportKind.Error);

    expect(reports[0]).toMatchObject({
      kind: ClientReportKind.Error,
      stack: 'Error: offline',
      nativeExit: null
    });
  });
});
