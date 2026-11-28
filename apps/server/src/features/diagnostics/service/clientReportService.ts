import type { ClientReport } from '@playliberty/contracts';

import type { DatabaseHandle } from '../../../platform/database/client.js';
import { clientReports } from '../../../platform/database/schema.js';

/* The report id is the idempotency key: a retry after a lost answer is a
 * successful no-op, not a second row. */
export function storeClientReport(
  database: DatabaseHandle,
  accountId: string,
  report: ClientReport,
  receivedAt: string
): void {
  database.db
    .insert(clientReports)
    .values({
      id: report.id,
      installId: report.installId,
      accountId,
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
      nativeExit:
        report.nativeExit === null ? null : JSON.stringify(report.nativeExit),
      breadcrumbs: JSON.stringify(report.breadcrumbs),
      requestIds: JSON.stringify(report.requestIds),
      player: report.player === null ? null : JSON.stringify(report.player),
      capturedAt: report.capturedAt,
      receivedAt
    })
    .onConflictDoNothing()
    .run();
}
