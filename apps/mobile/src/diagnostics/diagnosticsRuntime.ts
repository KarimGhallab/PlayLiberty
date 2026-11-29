import {
  ClientReportKind,
  type ClientReportNativeExit,
  type ClientReportPlayer
} from '@playliberty/contracts';

import type { ApiFailure } from '../api/tokenAdapter/tokenAdapter';
import { buildClientReport } from './clientReportBuilder/clientReportBuilder';
import type { ReportError } from './clientReportBuilder/clientReportBuilder';
import { ReportTrail } from './reportTrail/ReportTrail';
import type {
  IClientFailureReporter,
  IClientReportStore,
  ReportDeviceFacts,
  SessionSource
} from './types';

/* One report runtime: it owns the trail, the capture path and the session
 * boundary. Storage, HTTP and the session are ports. */

export interface Diagnostics extends IClientFailureReporter {
  setRoute(template: string): void;
  recordApiFailure(failure: ApiFailure): void;
  drain(): Promise<void>;
  endSession(): void;
  capturePendingExit(): Promise<void>;
  dispose(): void;
}

export interface DiagnosticsOptions {
  readonly enabled: boolean;
  readonly store: IClientReportStore;
  readonly uploader: { drain(): Promise<void> };
  readonly installId: () => Promise<string>;
  readonly deviceFacts: () => ReportDeviceFacts;
  readonly player: () => ClientReportPlayer | null;
  readonly nativeExit: () => ClientReportNativeExit | null;
  readonly acknowledgeNativeExit?: (exit: ClientReportNativeExit) => void;
  readonly now: () => number;
  readonly createId: () => string;
  readonly session: SessionSource;
}

export class DiagnosticsRuntime implements Diagnostics {
  private readonly _trail = new ReportTrail();
  private readonly _unsubscribe: () => void;

  constructor(private readonly _options: DiagnosticsOptions) {
    this._unsubscribe = _options.session.subscribe(signedIn => {
      if (!signedIn) {
        this.endSession();
      }
    });
  }

  setRoute(template: string): void {
    this._trail.setRoute(template);
  }

  recordApiFailure(failure: ApiFailure): void {
    this._trail.recordApiFailure(failure);
  }

  async capture(error: unknown, kind: ClientReportKind): Promise<void> {
    if (!this._options.enabled) {
      return;
    }

    try {
      const nativeExit = this._options.nativeExit();
      const report = buildClientReport({
        id: this._options.createId(),
        installId: await this._options.installId(),
        kind,
        error: normalizeError(error),
        route: this._trail.route(),
        breadcrumbs: this._trail.breadcrumbs(),
        requestIds: this._trail.requestIds(),
        player: this._options.player(),
        device: this._options.deviceFacts(),
        nativeExit,
        capturedAt: new Date(this._options.now()).toISOString()
      });

      await this._options.store.save(report);

      if (nativeExit !== null) {
        this._options.acknowledgeNativeExit?.(nativeExit);
      }

      await this.drain();
    } catch {
      /* Best effort: a full disk or a failed upload keeps the app usable. */
    }
  }

  async capturePendingExit(): Promise<void> {
    if (!this._options.enabled || this._options.nativeExit() === null) {
      return;
    }

    await this.capture(null, ClientReportKind.Crash);
  }

  drain(): Promise<void> {
    return this._options.uploader.drain();
  }

  endSession(): void {
    this._trail.clear();
  }

  dispose(): void {
    this._unsubscribe();
  }
}

function normalizeError(error: unknown): ReportError | null {
  if (error === null || error === undefined) {
    return null;
  }

  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack ?? null
    };
  }

  if (typeof error === 'string') {
    return { name: 'Error', message: error, stack: null };
  }

  let message: string;

  try {
    message = JSON.stringify(error) ?? String(error);
  } catch {
    message = String(error);
  }

  return { name: 'Error', message, stack: null };
}
