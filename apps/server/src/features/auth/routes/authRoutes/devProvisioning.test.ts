import { createHash } from 'node:crypto';

import { afterEach, describe, expect, it } from 'vitest';

import type { TestContext } from '../../../../app/testing/createTestContext.js';
import { createTestContext } from '../../../../app/testing/createTestContext.js';

let context: TestContext | undefined;

afterEach(async () => {
  await context?.cleanup();
  context = undefined;
});

describe('development provisioning', () => {
  it('provisions through the local issuer without Pangolin', async () => {
    context = await createTestContext({
      NODE_ENV: 'development',
      EDGE_ASSERTION: 'dev-edge'
    });

    const verifier = 'a'.repeat(64);
    const challenge = createHash('sha256')
      .update(verifier, 'ascii')
      .digest('base64url');
    const state = '0123456789abcdef';
    const redirectUri = 'dev.playliberty.app://provision';

    const provision = await context.app.inject({
      method: 'GET',
      url: `/provision?code_challenge=${challenge}&code_challenge_method=S256&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`,
      headers: {
        'remote-user': 'dev-user',
        'remote-user-id': 'dev-user',
        'x-playliberty-edge': 'dev-edge'
      }
    });

    expect(provision.statusCode).toBe(302);

    const location = provision.headers.location;

    if (location === undefined) {
      throw new Error('The provision answer carried no redirect.');
    }

    const code = new URL(location).searchParams.get('code');

    if (code === null) {
      throw new Error('The provision redirect carried no code.');
    }

    const exchange = await context.app.inject({
      method: 'POST',
      url: '/auth/exchange',
      headers: {
        'x-playliberty-edge': 'dev-edge',
        'x-playliberty-client': 'test'
      },
      payload: {
        code,
        code_verifier: verifier,
        redirect_uri: redirectUri
      }
    });

    expect(exchange.statusCode).toBe(200);
    expect(exchange.json()).toMatchObject({
      access: { id: expect.any(String), secret: expect.any(String) },
      refresh: { token: expect.any(String) }
    });
  });
});
