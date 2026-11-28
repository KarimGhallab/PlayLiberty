import { describe, expect, it, jest } from '@jest/globals';

import {
  ClientBreadcrumbKind,
  type ClientReport,
  ClientReportKind,
  type ClientReportNativeExit
} from '@playliberty/contracts';

import { DiagnosticsRuntime } from './diagnosticsRuntime';
import type { DiagnosticsOptions } from './diagnosticsRuntime';
import type { SessionSource } from './types';

const INSTALL_ID = '22222222-2222-4222-8222-222222222222';
const REPORT_ID = '11111111-1111-4111-8111-111111111111';
const NATIVE_EXIT: ClientReportNativeExit = {
  reason: 'REASON_CRASH_NATIVE',
  timestamp: '2026-11-27T09:59:00.000Z',
  description: 'native crash',
  trace: 'backtrace'
};

function harness(overrides: Partial<DiagnosticsOptions> = {}) {
  const reports: ClientReport[] = [];
  const acknowledge = jest.fn<(exit: ClientReportNativeExit) => void>();
  const drain = jest.fn(async () => undefined);
  let listener: ((signedIn: boolean) => void) | null = null;
  const session: SessionSource = {
    usable: async () => true,
    subscribe: next => {
      listener = next;

      return () => {
        listener = null;
      };
    }
  };
  const options: DiagnosticsOptions = {
    enabled: true,
    store: {
      save: async report => {
        reports.push(report);
      }
    },
    uploader: { drain },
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
    player: () => ({
      trackId: 'track-1',
      positionSeconds: 12,
      durationSeconds: 180,
      playing: true,
      queueLength: 4
    }),
    nativeExit: () => NATIVE_EXIT,
    acknowledgeNativeExit: acknowledge,
    now: () => Date.parse('2026-11-27T10:00:00.000Z'),
    createId: () => REPORT_ID,
    session,
    ...overrides
  };
  const runtime = new DiagnosticsRuntime(options);

  return {
    runtime,
    reports,
    acknowledge,
    drain,
    signOut: () => listener?.(false)
  };
}

describe('the diagnostics runtime', () => {
  it('builds, stores and uploads one report with the current trail', async () => {
    const { runtime, reports, acknowledge, drain } = harness();

    runtime.setRoute('/playlists/[playlistId]');
    runtime.recordApiFailure({
      method: 'GET',
      path: '/api/v1/tracks',
      status: 503,
      requestId: 'request-9'
    });

    await runtime.capture(new Error('boom'), ClientReportKind.Crash);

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
    expect(report?.breadcrumbs).toEqual([
      expect.objectContaining({
        kind: ClientBreadcrumbKind.Route,
        label: '/playlists/[playlistId]'
      }),
      expect.objectContaining({
        kind: ClientBreadcrumbKind.ApiFailure,
        label: 'GET /api/v1/tracks',
        status: 503,
        requestId: 'request-9'
      })
    ]);
    expect(report?.stack).toContain('boom');
    expect(acknowledge).toHaveBeenCalledWith(NATIVE_EXIT);
    expect(drain).toHaveBeenCalledTimes(1);
  });

  it('does nothing in the development build', async () => {
    const { runtime, reports, drain } = harness({ enabled: false });

    await runtime.capture(new Error('boom'), ClientReportKind.Crash);

    expect(reports).toEqual([]);
    expect(drain).not.toHaveBeenCalled();
  });

  it('turns a rejected value into an error report', async () => {
    const { runtime, reports } = harness({ nativeExit: () => null });

    await runtime.capture('offline', ClientReportKind.Error);

    expect(reports[0]).toMatchObject({
      kind: ClientReportKind.Error,
      stack: 'Error: offline',
      nativeExit: null
    });
  });

  it('clears the route, the breadcrumbs and the request ids at session end', async () => {
    const { runtime, reports } = harness();

    runtime.setRoute('/playlists/[playlistId]');
    runtime.recordApiFailure({
      method: 'GET',
      path: '/api/v1/tracks',
      status: 503,
      requestId: 'request-9'
    });
    runtime.endSession();

    await runtime.capture(new Error('boom'), ClientReportKind.Error);

    expect(reports[0]).toMatchObject({
      route: '/',
      breadcrumbs: [],
      requestIds: []
    });
  });

  it('clears the trail when the session reports a sign-out', async () => {
    const { runtime, reports, signOut } = harness();

    runtime.setRoute('/playlists/[playlistId]');
    signOut();

    await runtime.capture(new Error('boom'), ClientReportKind.Error);

    expect(reports[0]).toMatchObject({
      route: '/',
      breadcrumbs: [],
      requestIds: []
    });
  });

  it('captures the pending native exit only when one is waiting', async () => {
    const waiting = harness();
    await waiting.runtime.capturePendingExit();
    expect(waiting.reports).toHaveLength(1);

    const clean = harness({ nativeExit: () => null });
    await clean.runtime.capturePendingExit();
    expect(clean.reports).toEqual([]);
  });

  it('hands the drain to the uploader', async () => {
    const { runtime, drain } = harness();

    await runtime.drain();

    expect(drain).toHaveBeenCalledTimes(1);
  });
});
