import { ClientReportKind } from '@playliberty/contracts';

import { buildClientReport } from '../clientReportBuilder/clientReportBuilder';
import type { ReportError } from '../clientReportBuilder/clientReportBuilder';
import type { FailureReporterOptions, IClientFailureReporter } from './types';

/* The one capture path. It builds and stores before it uploads, and it never
 * throws: a diagnostics failure must not become the failure. */
export class FailureReporter implements IClientFailureReporter {
  constructor(private readonly _options: FailureReporterOptions) {}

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
        route: this._options.route(),
        breadcrumbs: this._options.breadcrumbs(),
        requestIds: this._options.requestIds(),
        player: this._options.player(),
        device: this._options.deviceFacts(),
        nativeExit,
        capturedAt: new Date(this._options.now()).toISOString()
      });

      await this._options.store.save(report);

      if (nativeExit !== null) {
        this._options.acknowledgeNativeExit?.(nativeExit);
      }

      await this._options.upload();
    } catch {
      /* Best effort: a full disk or a failed upload keeps the app usable. */
    }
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
