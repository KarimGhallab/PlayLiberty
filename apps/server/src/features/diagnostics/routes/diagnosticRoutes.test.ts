import { randomUUID } from 'node:crypto';

import { count, eq, sql } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';

import {
  ClientBreadcrumbKind,
  type ClientReport,
  ClientReportAcceptedSchema,
  ClientReportKind
} from '@playliberty/contracts';

import type { TestContext } from '../../../app/testing/createTestContext.js';
import { createTestContext } from '../../../app/testing/createTestContext.js';
import type { SeededAccount } from '../../../app/testing/fixtures.js';
import { seedAccount } from '../../../app/testing/fixtures.js';
import { recordingLogger } from '../../../app/testing/recordingLogger.js';

import type { DatabaseHandle } from '../../../platform/database/client.js';
import { accounts, clientReports } from '../../../platform/database/schema.js';
import { pruneClientReports } from '../../prune/service/pruneService.js';
import { storeClientReport } from '../service/clientReportService.js';

let context: TestContext | undefined;

afterEach(async () => {
  await context?.cleanup();
  context = undefined;
});

function database(): DatabaseHandle {
  if (context === undefined) {
    throw new Error('the test context is not created');
  }

  return context.database;
}

export function validReport(
  overrides: Partial<ClientReport> = {}
): ClientReport {
  return {
    id: randomUUID(),
    installId: randomUUID(),
    kind: ClientReportKind.Crash,
    appVersion: '1.2.3',
    versionCode: 1_002_003,
    platform: 'android',
    osVersion: '14',
    deviceModel: 'Pixel 8',
    deviceBrand: 'Google',
    abi: 'arm64-v8a',
    route: '/playlists/:playlistId',
    fingerprint: 'fingerprint-1',
    stack: 'Error: boom\n    at play',
    nativeExit: null,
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
    capturedAt: '2026-11-27T10:00:01.000Z',
    ...overrides
  };
}

function postRaw(
  account: SeededAccount,
  payload: unknown,
  withClientHeader = true
) {
  if (context === undefined) {
    throw new Error('the test context is not created');
  }

  const headers: Record<string, string> = {
    'remote-user': account.pangolinUserId,
    'remote-name': account.displayName
  };

  if (withClientHeader) {
    headers['x-playliberty-client'] = 'mobile';
  }

  return context.app.inject({
    method: 'POST',
    url: '/api/v1/diagnostics/reports',
    headers,
    payload
  });
}

function reportCount(): number {
  return (
    database().db.select({ value: count() }).from(clientReports).get()?.value ??
    0
  );
}

describe('POST /diagnostics/reports', () => {
  it('accepts a report and stores it against the edge account', async () => {
    context = await createTestContext();
    const account = seedAccount(database(), { displayName: 'Ada' });
    const report = validReport();

    const response = await postRaw(account, report);

    expect(response.statusCode).toBe(202);
    expect(ClientReportAcceptedSchema.parse(response.json())).toEqual({
      id: report.id
    });
    expect(reportCount()).toBe(1);

    const row = database().db.select().from(clientReports).get();
    expect(row).toMatchObject({
      id: report.id,
      installId: report.installId,
      accountId: account.accountId,
      kind: report.kind,
      appVersion: report.appVersion,
      versionCode: report.versionCode,
      platform: report.platform,
      osVersion: report.osVersion,
      deviceModel: report.deviceModel,
      deviceBrand: report.deviceBrand,
      abi: report.abi,
      route: report.route,
      fingerprint: report.fingerprint,
      stack: report.stack,
      capturedAt: report.capturedAt
    });
    expect(JSON.parse(row?.breadcrumbs ?? 'null')).toEqual(report.breadcrumbs);
    expect(JSON.parse(row?.requestIds ?? 'null')).toEqual(report.requestIds);
    expect(JSON.parse(row?.player ?? 'null')).toEqual(report.player);
  });

  it('answers 202 for a duplicate report id and writes no second row', async () => {
    context = await createTestContext();
    const account = seedAccount(database());
    const report = validReport();

    const first = await postRaw(account, report);
    const second = await postRaw(account, report);

    expect(first.statusCode).toBe(202);
    expect(second.statusCode).toBe(202);
    expect(second.json()).toEqual({ id: report.id });
    expect(reportCount()).toBe(1);
  });

  it('refuses a report without the mobile client header', async () => {
    context = await createTestContext();
    const account = seedAccount(database());

    const response = await postRaw(account, validReport(), false);

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ code: 'csrf_header_missing' });
    expect(reportCount()).toBe(0);
  });

  it('answers 400 for a malformed body and writes nothing', async () => {
    context = await createTestContext();
    const account = seedAccount(database());

    const response = await postRaw(account, { id: 'not-a-uuid' });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'invalid_request' });
    expect(reportCount()).toBe(0);
  });

  it('refuses a body above 1 MB', async () => {
    context = await createTestContext();
    const account = seedAccount(database());
    const report = validReport({ stack: 'x'.repeat(1_100_000) });

    const response = await postRaw(account, report);

    expect(response.statusCode).toBe(413);
    expect(reportCount()).toBe(0);
  });

  it('ignores an unknown field and stores the known ones', async () => {
    context = await createTestContext();
    const account = seedAccount(database());
    const report = validReport();

    const response = await postRaw(account, {
      ...report,
      playerContext: { trackTitle: 'should not travel' }
    });

    expect(response.statusCode).toBe(202);
    const row = database().db.select().from(clientReports).get();
    expect(row?.id).toBe(report.id);
    expect(JSON.stringify(row)).not.toContain('should not travel');
  });

  it('removes the account reports when the account is deleted', async () => {
    context = await createTestContext();
    const account = seedAccount(database());

    await postRaw(account, validReport());
    expect(reportCount()).toBe(1);

    database()
      .db.delete(accounts)
      .where(eq(accounts.id, account.accountId))
      .run();

    expect(reportCount()).toBe(0);
  });

  it('groups seeded reports by version, kind and fingerprint', async () => {
    let clock = Date.parse('2026-11-27T10:00:00.000Z');
    context = await createTestContext(
      {},
      {
        now: () => {
          clock += 1000;
          return clock;
        }
      }
    );
    const account = seedAccount(database());
    const shared = {
      fingerprint: 'shared-fingerprint',
      appVersion: '1.2.3',
      kind: ClientReportKind.Crash
    };

    await postRaw(account, validReport(shared));
    await postRaw(account, validReport(shared));
    await postRaw(account, validReport(shared));
    await postRaw(account, validReport({ fingerprint: 'other-fingerprint' }));

    const grouped = database()
      .db.select({
        appVersion: clientReports.appVersion,
        kind: clientReports.kind,
        fingerprint: clientReports.fingerprint,
        total: sql<number>`count(*)`,
        firstSeen: sql<string>`min(${clientReports.receivedAt})`,
        lastSeen: sql<string>`max(${clientReports.receivedAt})`
      })
      .from(clientReports)
      .groupBy(
        clientReports.appVersion,
        clientReports.kind,
        clientReports.fingerprint
      )
      .all();

    const sharedGroup = grouped.find(
      group => group.fingerprint === 'shared-fingerprint'
    );
    expect(sharedGroup).toMatchObject({
      appVersion: '1.2.3',
      kind: ClientReportKind.Crash,
      total: 3
    });
    expect(sharedGroup?.firstSeen).not.toBe(sharedGroup?.lastSeen);
    expect(
      grouped.find(group => group.fingerprint === 'other-fingerprint')?.total
    ).toBe(1);

    const indexes = database()
      .sqlite.prepare(`select name from pragma_index_list('client_report')`)
      .pluck()
      .all()
      .map(name => String(name));
    expect(indexes).toEqual(
      expect.arrayContaining([
        'client_report_fingerprint_idx',
        'client_report_received_idx'
      ])
    );
  });

  it('prunes a report older than 90 days and keeps a newer one', async () => {
    context = await createTestContext();
    const account = seedAccount(database());
    const now = Date.parse('2026-11-27T10:00:00.000Z');
    const old = validReport();
    const fresh = validReport();

    storeClientReport(
      database(),
      account.accountId,
      old,
      new Date(now - 91 * 24 * 60 * 60 * 1000).toISOString()
    );
    storeClientReport(
      database(),
      account.accountId,
      fresh,
      new Date(now - 89 * 24 * 60 * 60 * 1000).toISOString()
    );

    const { logger } = recordingLogger();
    const removed = pruneClientReports({
      database: database(),
      logger,
      now: () => now
    });

    expect(removed).toBe(1);
    const ids = database()
      .db.select({ id: clientReports.id })
      .from(clientReports)
      .all()
      .map(row => row.id);
    expect(ids).toEqual([fresh.id]);
  });
});
