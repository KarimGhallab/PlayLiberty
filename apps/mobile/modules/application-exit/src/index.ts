import { requireOptionalNativeModule } from 'expo';

export interface NativeApplicationExit {
  readonly reason: string;
  /* Epoch milliseconds. */
  readonly timestamp: number;
  readonly description: string | null;
  readonly trace: string | null;
}

export interface ApplicationExitNativeModule {
  getLastExit(): NativeApplicationExit | null;
  acknowledgeExit(timestamp: number): void;
  getAbi(): string;
}

export default requireOptionalNativeModule<ApplicationExitNativeModule>(
  'ApplicationExit'
);
