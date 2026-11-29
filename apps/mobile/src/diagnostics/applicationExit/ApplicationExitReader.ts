import type { ClientReportNativeExit } from '@playliberty/contracts';

import ApplicationExitModule, {
  type ApplicationExitNativeModule,
  type NativeApplicationExit
} from '../../../modules/application-exit/src/index';

/* Caches the exit for one launch and clears it only after a report is stored,
 * so a failed write retries next launch instead of losing the exit. */
export class ApplicationExitReader {
  private _pending: ClientReportNativeExit | null | undefined;

  constructor(private readonly _module: ApplicationExitNativeModule | null) {}

  peek(): ClientReportNativeExit | null {
    if (this._pending === undefined) {
      this._pending = this._read();
    }

    return this._pending;
  }

  acknowledge(exit: ClientReportNativeExit): void {
    this._module?.acknowledgeExit(Date.parse(exit.timestamp));
    this._pending = null;
  }

  abi(): string | null {
    return this._module?.getAbi() ?? null;
  }

  private _read(): ClientReportNativeExit | null {
    const exit: NativeApplicationExit | null =
      this._module?.getLastExit() ?? null;

    if (exit === null) {
      return null;
    }

    return {
      reason: exit.reason,
      timestamp: new Date(exit.timestamp).toISOString(),
      description: exit.description,
      trace: exit.trace
    };
  }
}

export const applicationExitReader = new ApplicationExitReader(
  ApplicationExitModule
);
