import type { ReportDeviceFacts } from '../../types';

export interface DevicePlatformFacts {
  readonly os: string;
  readonly version: string | number;
  readonly constants: unknown;
}

export interface ExpoConfigFacts {
  readonly version?: string;
  readonly android?: { readonly versionCode?: number };
}

export function deviceFactsFrom(
  platform: DevicePlatformFacts,
  config: ExpoConfigFacts | null,
  abi: string | null = null
): ReportDeviceFacts {
  return {
    appVersion:
      config?.version === undefined || config.version.length === 0
        ? '0.0.0'
        : config.version,
    versionCode: config?.android?.versionCode ?? 0,
    platform: platform.os,
    osVersion: String(platform.version),
    deviceModel: readString(platform.constants, 'Model', 'unknown'),
    deviceBrand: readString(platform.constants, 'Brand', 'unknown'),
    abi
  };
}

function readString(value: unknown, key: string, fallback: string): string {
  if (typeof value !== 'object' || value === null || !(key in value)) {
    return fallback;
  }

  const field: unknown = Reflect.get(value, key);

  return typeof field === 'string' && field.length > 0 ? field : fallback;
}
