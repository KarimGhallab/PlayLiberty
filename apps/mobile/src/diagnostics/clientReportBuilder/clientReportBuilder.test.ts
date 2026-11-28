import { describe, expect, it } from '@jest/globals';

import {
  ClientBreadcrumbKind,
  type ClientReportBreadcrumb,
  ClientReportKind,
  ClientReportSchema
} from '@playliberty/contracts';

import { utf8ByteLength } from '../utf8ByteLength';
import { buildClientReport } from './clientReportBuilder';
import type { BuildClientReportInput } from './clientReportBuilder';

const device = {
  appVersion: '1.2.3',
  versionCode: 1_002_003,
  platform: 'android',
  osVersion: '14',
  deviceModel: 'Pixel 8',
  deviceBrand: 'Google',
  abi: null
};

const error = {
  name: 'TypeError',
  message: 'cannot read queue',
  stack: 'TypeError: cannot read queue\n    at play (index.js:10:3)'
};

function input(
  overrides: Partial<BuildClientReportInput> = {}
): BuildClientReportInput {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    installId: '22222222-2222-4222-8222-222222222222',
    kind: ClientReportKind.Crash,
    error,
    route: '/playlists/:playlistId',
    breadcrumbs: [
      {
        timestamp: '2026-11-27T10:00:00.000Z',
        kind: ClientBreadcrumbKind.Route,
        label: 'playlist detail',
        status: null,
        requestId: null
      }
    ],
    requestIds: [{ requestId: 'request-1', status: 500 }],
    player: {
      trackId: null,
      positionSeconds: 12.5,
      durationSeconds: 180,
      playing: true,
      queueLength: 4
    },
    device,
    nativeExit: null,
    capturedAt: '2026-11-27T10:00:01.000Z',
    ...overrides
  };
}

describe('buildClientReport', () => {
  it('builds the full report the contract accepts', () => {
    const report = buildClientReport(input());

    expect(ClientReportSchema.parse(report)).toEqual(report);
    expect(report).toMatchObject({
      id: '11111111-1111-4111-8111-111111111111',
      installId: '22222222-2222-4222-8222-222222222222',
      kind: ClientReportKind.Crash,
      appVersion: '1.2.3',
      versionCode: 1_002_003,
      platform: 'android',
      osVersion: '14',
      deviceModel: 'Pixel 8',
      deviceBrand: 'Google',
      abi: null,
      route: '/playlists/:playlistId',
      capturedAt: '2026-11-27T10:00:01.000Z'
    });
    expect(report.stack).toContain('TypeError');
    expect(report.breadcrumbs).toHaveLength(1);
    expect(report.requestIds).toEqual([
      { requestId: 'request-1', status: 500 }
    ]);
    expect(report.player).toEqual(input().player);
  });

  it('removes a token and a credentialed URL from the stack and the breadcrumbs', () => {
    const token = 'secret-token-value';
    const report = buildClientReport(
      input({
        error: {
          name: 'Error',
          message: 'request failed',
          stack: [
            `GET https://edge.test/tracks/1?access_token=${token}`,
            `P-Access-Token: ${token}`,
            `Authorization: Bearer ${token}`,
            'GET https://user:password@edge.test/audio.m4a'
          ].join('\n')
        },
        breadcrumbs: [
          {
            timestamp: '2026-11-27T10:00:00.000Z',
            kind: ClientBreadcrumbKind.ApiFailure,
            label: `stream failed https://edge.test/a.m4a?token=${token}`,
            status: 403,
            requestId: 'request-2'
          }
        ],
        route: `/playlists/:playlistId?access_token=${token}`
      })
    );

    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain(token);
    expect(serialized).not.toContain('password');
    expect(serialized).toContain('[redacted]');
  });

  it('keeps the last 50 breadcrumbs and caps the serialized report at 256 KB', () => {
    const breadcrumbs: ClientReportBreadcrumb[] = Array.from(
      { length: 60 },
      (_unused, index) => ({
        timestamp: '2026-11-27T10:00:00.000Z',
        kind: ClientBreadcrumbKind.Playback,
        label: `event-${index}`
      })
    );

    const report = buildClientReport(
      input({
        error: {
          name: 'Error',
          message: 'boom',
          stack: 'x'.repeat(400_000)
        },
        breadcrumbs
      })
    );

    expect(report.breadcrumbs).toHaveLength(50);
    expect(report.breadcrumbs[0]?.label).toBe('event-10');
    expect(report.stack?.length).toBeLessThan(400_000);
    expect(utf8ByteLength(JSON.stringify(report))).toBeLessThanOrEqual(
      256 * 1024
    );
  });

  it('computes the same fingerprint for the same failure and a different one for a changed stack', () => {
    const first = buildClientReport(input());
    const same = buildClientReport(input());
    const changed = buildClientReport(
      input({
        error: {
          ...error,
          stack: `${error.stack}\n    at next (index.js:20:1)`
        }
      })
    );

    expect(first.fingerprint).toBe(same.fingerprint);
    expect(changed.fingerprint).not.toBe(first.fingerprint);
  });

  it('caps a long native exit trace at the report limit', () => {
    const report = buildClientReport(
      input({
        error: null,
        nativeExit: {
          reason: 'REASON_ANR',
          timestamp: '2026-11-27T09:59:00.000Z',
          description: 'main thread blocked',
          trace: 'x'.repeat(400_000)
        }
      })
    );

    expect(report.nativeExit?.trace?.length).toBeLessThan(400_000);
    expect(utf8ByteLength(JSON.stringify(report))).toBeLessThanOrEqual(
      256 * 1024
    );
  });
});
