import { describe, expect, it } from '@jest/globals';

import { deviceFactsFrom } from './deviceFactsFrom';

describe('deviceFactsFrom', () => {
  it('reads the model, brand, version, version code and ABI', () => {
    expect(
      deviceFactsFrom(
        {
          os: 'android',
          version: 34,
          constants: { Model: 'Pixel 8', Brand: 'Google' }
        },
        {
          version: '1.2.3',
          android: { versionCode: 1_002_003 }
        },
        'arm64-v8a'
      )
    ).toEqual({
      appVersion: '1.2.3',
      versionCode: 1_002_003,
      platform: 'android',
      osVersion: '34',
      deviceModel: 'Pixel 8',
      deviceBrand: 'Google',
      abi: 'arm64-v8a'
    });
  });

  it('uses stable placeholders when the platform report is incomplete', () => {
    expect(
      deviceFactsFrom({ os: 'android', version: 34, constants: {} }, null)
    ).toMatchObject({
      appVersion: '0.0.0',
      versionCode: 0,
      deviceModel: 'unknown',
      deviceBrand: 'unknown',
      abi: null
    });
  });
});
