import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { ReportDeviceFacts } from '../types';
import { deviceFactsFrom } from './deviceFactsFrom/deviceFactsFrom';

/* Missing platform constants become placeholders, never a throw. */
export function readDeviceFacts(abi: string | null = null): ReportDeviceFacts {
  return deviceFactsFrom(
    {
      os: Platform.OS,
      version: Platform.Version,
      constants: Platform.constants
    },
    Constants.expoConfig,
    abi
  );
}
