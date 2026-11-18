import { describe, expect, it } from 'vitest';

import { loadConfig } from '../../../../platform/config/loadConfig/loadConfig.js';
import { LocalPangolinClient } from '../LocalPangolinClient.js';
import { PangolinClient } from '../PangolinClient/PangolinClient.js';
import { createPangolinClient } from './createPangolinClient.js';

const REQUIRED = { MEDIA_ROOT: '/media', DATABASE_PATH: '/db.sqlite' };

describe('createPangolinClient', () => {
  it('uses the configured Pangolin client', () => {
    const client = createPangolinClient(
      loadConfig({
        NODE_ENV: 'production',
        ...REQUIRED,
        EDGE_ASSERTION: 'the-edge-secret',
        PANGOLIN_API_URL: 'https://pangolin.example/v1',
        PANGOLIN_RESOURCE_ID: '1',
        PANGOLIN_INTEGRATION_API_KEY: 'the-key'
      })
    );

    expect(client).toBeInstanceOf(PangolinClient);
  });

  it('uses the local issuer in development without Pangolin', () => {
    const client = createPangolinClient(
      loadConfig({
        NODE_ENV: 'development',
        ...REQUIRED,
        EDGE_ASSERTION: 'the-edge-secret'
      })
    );

    expect(client).toBeInstanceOf(LocalPangolinClient);
  });

  it('gives test and production no issuer without Pangolin', () => {
    expect(
      createPangolinClient(loadConfig({ NODE_ENV: 'test', ...REQUIRED }))
    ).toBeNull();
    expect(
      createPangolinClient(
        loadConfig({
          NODE_ENV: 'production',
          ...REQUIRED,
          EDGE_ASSERTION: 'the-edge-secret'
        })
      )
    ).toBeNull();
  });
});
