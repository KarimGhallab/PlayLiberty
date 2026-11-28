import type {
  ClientReportBreadcrumb,
  ClientReportKind,
  ClientReportNativeExit,
  ClientReportPlayer,
  ClientReportRequestId
} from '@playliberty/contracts';

import type { IClientReportStore, ReportDeviceFacts } from '../types';

export interface IClientFailureReporter {
  capture(error: unknown, kind: ClientReportKind): Promise<void>;
}

export interface FailureReporterOptions {
  readonly enabled: boolean;
  readonly store: IClientReportStore;
  readonly installId: () => Promise<string>;
  readonly deviceFacts: () => ReportDeviceFacts;
  readonly route: () => string;
  readonly player: () => ClientReportPlayer | null;
  readonly breadcrumbs: () => readonly ClientReportBreadcrumb[];
  readonly requestIds: () => readonly ClientReportRequestId[];
  readonly nativeExit: () => ClientReportNativeExit | null;
  readonly acknowledgeNativeExit?: (exit: ClientReportNativeExit) => void;
  readonly now: () => number;
  readonly createId: () => string;
  readonly upload: () => Promise<void>;
}
