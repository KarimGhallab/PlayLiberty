import { randomUUID } from 'expo-crypto';

import { mobileSession } from '../auth/session/session';
import { ExpoReportFileStore } from './ExpoReportFileStore';
import { SecureInstallIdStorage } from './SecureInstallIdStorage';
import { applicationExitReader } from './applicationExit/ApplicationExitReader';
import { readDeviceFacts } from './deviceFacts/readDeviceFacts';
import { DiagnosticsRuntime } from './diagnosticsRuntime';
import { InstallIdStore } from './installId/InstallIdStore';
import { PendingReportStore } from './pendingReportStore/PendingReportStore';
import { readPlayerContext } from './playerContext';
import { ReportUploader } from './reportUploader/ReportUploader';
import { sendClientReport } from './sendClientReport';
import type { SessionSource } from './types';

/* The app's one diagnostics runtime. The store, the HTTP transport and the
 * session are adapters behind the ports it names. */
const session: SessionSource = {
  usable: async () => (await mobileSession.usableAccessToken()) !== null,
  subscribe: listener =>
    mobileSession.subscribe(record => listener(record !== null))
};

const store = new PendingReportStore(new ExpoReportFileStore());

const uploader = new ReportUploader({
  store,
  send: sendClientReport,
  hasSession: session.usable
});

const installId = new InstallIdStore(new SecureInstallIdStorage(), randomUUID);

export const diagnostics = new DiagnosticsRuntime({
  enabled: !__DEV__,
  store,
  uploader,
  installId: () => installId.get(),
  deviceFacts: () => readDeviceFacts(applicationExitReader.abi()),
  player: readPlayerContext,
  nativeExit: () => applicationExitReader.peek(),
  acknowledgeNativeExit: exit => applicationExitReader.acknowledge(exit),
  now: Date.now,
  createId: randomUUID,
  session
});
