import { randomUUID } from 'expo-crypto';

import { ClientReportKind } from '@playliberty/contracts';

import { mobileSession } from '../auth/session/session';
import { ExpoReportFileStore } from './ExpoReportFileStore';
import { SecureInstallIdStorage } from './SecureInstallIdStorage';
import { applicationExitReader } from './applicationExit/ApplicationExitReader';
import { readDeviceFacts } from './deviceFacts/readDeviceFacts';
import { FailureReporter } from './failureReporter/FailureReporter';
import { InstallIdStore } from './installId/InstallIdStore';
import { PendingReportStore } from './pendingReportStore/PendingReportStore';
import { readPlayerContext } from './playerContext';
import { reportTrail } from './reportTrail/ReportTrail';
import { ReportUploader } from './reportUploader/ReportUploader';
import { sendClientReport } from './sendClientReport';

/* The app's diagnostics objects, built once and shared by capture and upload. */
export const installIdStore = new InstallIdStore(
  new SecureInstallIdStorage(),
  randomUUID
);

export const pendingReportStore = new PendingReportStore(
  new ExpoReportFileStore()
);

export const reportUploader = new ReportUploader({
  store: pendingReportStore,
  send: sendClientReport,
  hasSession: async () => (await mobileSession.usableAccessToken()) !== null
});

export const failureReporter = new FailureReporter({
  enabled: !__DEV__,
  store: pendingReportStore,
  installId: () => installIdStore.get(),
  deviceFacts: () => readDeviceFacts(applicationExitReader.abi()),
  route: () => reportTrail.route(),
  player: readPlayerContext,
  breadcrumbs: () => reportTrail.breadcrumbs(),
  requestIds: () => reportTrail.requestIds(),
  nativeExit: () => applicationExitReader.peek(),
  acknowledgeNativeExit: exit => applicationExitReader.acknowledge(exit),
  now: Date.now,
  createId: randomUUID,
  upload: () => reportUploader.drain()
});

/* A process that died before the last launch leaves its exit here. The report
 * is its own crash; a clean stop returns null and records nothing. */
export async function capturePendingApplicationExit(): Promise<void> {
  if (__DEV__ || applicationExitReader.peek() === null) {
    return;
  }

  await failureReporter.capture(null, ClientReportKind.Crash);
}
