import type { IClientFailureReporter } from '../failureReporter/types';

export type GlobalHandler = (error: unknown, isFatal?: boolean) => void;

export interface GlobalErrorUtils {
  setGlobalHandler(handler: GlobalHandler): void;
  getGlobalHandler(): GlobalHandler;
}

export interface RejectionTrackingOptions {
  readonly allRejections: boolean;
  readonly onUnhandled: (id: number, error: unknown) => void;
}

export interface RejectionTracker {
  enable(options: RejectionTrackingOptions): void;
}

export interface InstallGlobalFailureCaptureOptions {
  readonly enabled: boolean;
  readonly reporter: IClientFailureReporter;
  readonly errorUtils?: GlobalErrorUtils;
  readonly rejectionTracker?: RejectionTracker;
}
