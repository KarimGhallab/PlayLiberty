import type { ClientReport } from '@playliberty/contracts';

import type { IReportQueue } from '../types';

export type SendClientReport = (report: ClientReport) => Promise<number>;

export interface ReportUploaderOptions {
  readonly store: IReportQueue;
  readonly send: SendClientReport;
  readonly hasSession: () => Promise<boolean>;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly retryDelaysMs?: readonly number[];
}

type Delivery = 'sent' | 'drop' | 'keep';

const DEFAULT_RETRY_DELAYS_MS = [1000, 2000, 4000];

/* One drain at a time, oldest report first. A transient failure stops the
 * drain; the next foreground retries. */
export class ReportUploader {
  private _inFlight: Promise<void> | null = null;
  private readonly _retryDelaysMs: readonly number[];
  private readonly _sleep: (ms: number) => Promise<void>;

  constructor(private readonly _options: ReportUploaderOptions) {
    this._retryDelaysMs = _options.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;
    this._sleep =
      _options.sleep ??
      (ms =>
        new Promise(resolve => {
          setTimeout(resolve, ms);
        }));
  }

  drain(): Promise<void> {
    if (this._inFlight !== null) {
      return this._inFlight;
    }

    const run = this._drain()
      .catch(() => undefined)
      .finally(() => {
        this._inFlight = null;
      });
    this._inFlight = run;

    return run;
  }

  private async _drain(): Promise<void> {
    if (!(await this._options.hasSession())) {
      return;
    }

    /* Re-read after each batch: a report saved while this drain runs is sent
     * before the drain completes. */
    for (;;) {
      const reports = await this._options.store.pending();

      if (reports.length === 0) {
        return;
      }

      for (const report of reports) {
        const delivery = await this._deliver(report);

        if (delivery === 'keep') {
          return;
        }
      }
    }
  }

  private async _deliver(report: ClientReport): Promise<Delivery> {
    for (let attempt = 0; ; attempt += 1) {
      if (attempt > 0) {
        await this._sleep(this._retryDelaysMs[attempt - 1] ?? 0);
      }

      let status: number;

      try {
        status = await this._options.send(report);
      } catch {
        if (attempt < this._retryDelaysMs.length) {
          continue;
        }

        return 'keep';
      }

      if (status >= 200 && status < 300) {
        await this._options.store.remove(report.id);
        return 'sent';
      }

      if (status === 401 || status === 403) {
        return 'keep';
      }

      if (status >= 500) {
        if (attempt < this._retryDelaysMs.length) {
          continue;
        }

        return 'keep';
      }

      await this._options.store.remove(report.id);
      return 'drop';
    }
  }
}
