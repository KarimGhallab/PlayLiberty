import { afterEach, describe, expect, it } from 'vitest';

import { REQUEST_ID_HEADER } from '@playliberty/contracts';

import type { TestContext } from './testing/createTestContext.js';
import { createTestContext } from './testing/createTestContext.js';

let context: TestContext | undefined;

afterEach(async () => {
  await context?.cleanup();
  context = undefined;
});

function header(response: {
  headers: Record<string, string | string[] | number | undefined>;
}): string | null {
  const value = response.headers[REQUEST_ID_HEADER.toLowerCase()];

  if (value === undefined) {
    return null;
  }

  return Array.isArray(value) ? value.join(',') : String(value);
}

describe('the request id header', () => {
  it('returns the id the caller supplied on a successful response', async () => {
    context = await createTestContext();

    const response = await context.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        'remote-user': 'account-1',
        'remote-user-id': 'account-1',
        'remote-name': 'Ada',
        'x-request-id': 'request-1'
      }
    });

    expect(response.statusCode).toBe(200);
    expect(header(response)).toBe('request-1');
  });

  it('returns the id on an error response', async () => {
    context = await createTestContext();

    const response = await context.app.inject({
      method: 'GET',
      url: '/api/v1/does-not-exist',
      headers: {
        'remote-user': 'account-1',
        'remote-name': 'Ada',
        'x-request-id': 'request-2'
      }
    });

    expect(response.statusCode).toBe(404);
    expect(header(response)).toBe('request-2');
  });

  it('generates an id when the caller sends none', async () => {
    context = await createTestContext();

    const response = await context.app.inject({
      method: 'GET',
      url: '/healthz'
    });

    expect(response.statusCode).toBe(200);
    expect(header(response)).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
    );
  });
});
