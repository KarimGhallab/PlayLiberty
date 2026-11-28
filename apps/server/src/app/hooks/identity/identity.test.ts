import { count } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';

import { UserRole } from '@playliberty/contracts';

import type {
  IPangolinClient,
  MintedResourceAccessToken,
  OrgUser
} from '../../../shared/pangolin.js';

import { accounts } from '../../../platform/database/schema.js';
import type { TestContext } from '../../testing/createTestContext.js';
import { createTestContext } from '../../testing/createTestContext.js';
import { recordingLogger } from '../../testing/recordingLogger.js';
import { TestPangolinClient } from '../../testing/testPangolin.js';

class FailingPangolinClient implements IPangolinClient {
  async mintResourceAccessToken(): Promise<MintedResourceAccessToken> {
    return { id: 'token', secret: 'secret' };
  }

  async deleteResourceAccessToken(): Promise<void> {
    return Promise.resolve();
  }

  async readOrgUser(): Promise<OrgUser> {
    throw new Error('Pangolin is down');
  }
}

let context: TestContext | undefined;

afterEach(async () => {
  await context?.cleanup();
  context = undefined;
});

describe('the identity hook', () => {
  it('rejects an unauthenticated API request', async () => {
    context = await createTestContext();

    const response = await context.app.inject({
      method: 'GET',
      url: '/api/v1/me'
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ code: 'unauthenticated' });
  });

  it('auto-provisions an account from the forwarded headers', async () => {
    context = await createTestContext();
    const headers = {
      'remote-user': 'pangolin-user-1',
      'remote-user-id': 'pangolin-record-1',
      'remote-name': 'Ada',
      'remote-email': 'ada@example.com'
    };

    const first = await context.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers
    });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({ displayName: 'Ada', role: 'member' });

    const second = await context.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers
    });
    expect(second.json().id).toBe(first.json().id);

    const total = context.database.db
      .select({ value: count() })
      .from(accounts)
      .get();
    expect(total?.value).toBe(1);
  });

  it('refreshes an existing account on a later request', async () => {
    context = await createTestContext();
    const first = {
      'remote-user': 'pangolin-user-1',
      'remote-user-id': 'pangolin-record-1',
      'remote-name': 'Ada'
    };

    await context.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: first
    });
    const second = await context.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        ...first,
        'remote-name': 'Ada Lovelace',
        'remote-email': 'ada@example.com'
      }
    });

    expect(second.json()).toMatchObject({
      displayName: 'Ada Lovelace',
      email: 'ada@example.com'
    });
  });

  it.each([
    {
      title: 'an Admin with the flag',
      roles: [{ roleId: 'a', name: 'Admin', isAdmin: true }],
      expected: 'admin'
    },
    {
      title: 'an Admin without the flag',
      roles: [{ roleId: 'a', name: 'Admin', isAdmin: false }],
      expected: 'demo'
    },
    {
      title: 'a flagged role with another name',
      roles: [{ roleId: 'a', name: 'Owner', isAdmin: true }],
      expected: 'demo'
    },
    {
      title: 'a Member',
      roles: [{ roleId: 'm', name: 'Member', isAdmin: false }],
      expected: 'member'
    },
    {
      title: 'a Demo',
      roles: [{ roleId: 'd', name: 'Demo', isAdmin: false }],
      expected: 'demo'
    },
    {
      title: 'an unknown role',
      roles: [{ roleId: 'x', name: 'Owner', isAdmin: false }],
      expected: 'demo'
    },
    {
      title: 'no role',
      roles: [],
      expected: 'demo'
    }
  ])('maps $title', async ({ roles, expected }) => {
    context = await createTestContext(
      {},
      {
        pangolin: new TestPangolinClient({}).withRoles(
          'pangolin-record-1',
          roles
        )
      }
    );

    const response = await context.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        'remote-user': 'pangolin-user-1',
        'remote-user-id': 'pangolin-record-1'
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().role).toBe(expected);
  });

  it('writes the observed role and audits one change', async () => {
    const { logger, lines } = recordingLogger();
    context = await createTestContext(
      {},
      {
        loggerInstance: logger,
        pangolin: new TestPangolinClient({
          'pangolin-record-1': UserRole.Admin
        })
      }
    );
    const headers = {
      'remote-user': 'pangolin-user-1',
      'remote-user-id': 'pangolin-record-1'
    };

    await context.app.inject({ method: 'GET', url: '/api/v1/me', headers });
    await context.app.inject({ method: 'GET', url: '/api/v1/me', headers });

    const stored = context.database.db
      .select({ role: accounts.role })
      .from(accounts)
      .get();
    expect(stored?.role).toBe(UserRole.Admin);
    expect(lines.filter(line => line.action === 'role_assigned')).toHaveLength(
      1
    );
  });

  it('answers 503 when the role read has no record id', async () => {
    context = await createTestContext();

    const response = await context.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { 'remote-user': 'pangolin-user-1' }
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      code: 'role_source_unavailable'
    });
  });

  it('answers 503 when the role read fails', async () => {
    context = await createTestContext(
      {},
      { pangolin: new FailingPangolinClient() }
    );

    const response = await context.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        'remote-user': 'pangolin-user-1',
        'remote-user-id': 'pangolin-record-1'
      }
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      code: 'role_source_unavailable'
    });
  });

  it('answers 503 when the role source is not configured', async () => {
    context = await createTestContext({}, { pangolin: null });

    const response = await context.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        'remote-user': 'pangolin-user-1',
        'remote-user-id': 'pangolin-record-1'
      }
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      code: 'role_source_unavailable'
    });
  });

  it('answers 503 when Pangolin names more than one known role', async () => {
    context = await createTestContext(
      {},
      {
        pangolin: new TestPangolinClient({}).withRoles('pangolin-record-1', [
          { roleId: 'admin', name: 'Admin', isAdmin: true },
          { roleId: 'member', name: 'Member', isAdmin: false }
        ])
      }
    );

    const response = await context.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        'remote-user': 'pangolin-user-1',
        'remote-user-id': 'pangolin-record-1'
      }
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      code: 'role_source_unavailable'
    });
  });

  it('exempts the health endpoints from authentication', async () => {
    context = await createTestContext();

    const response = await context.app.inject({
      method: 'GET',
      url: '/healthz'
    });

    expect(response.statusCode).toBe(200);
  });

  it('refuses a forged identity header that carries no edge assertion', async () => {
    context = await createTestContext({ EDGE_ASSERTION: 'the-edge-secret' });

    const response = await context.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { 'remote-user': 'attacker-pangolin-user' }
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ code: 'unauthenticated' });
  });

  it('refuses a wrong edge assertion', async () => {
    context = await createTestContext({ EDGE_ASSERTION: 'the-edge-secret' });

    const response = await context.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        'remote-user': 'pangolin-user-1',
        'x-playliberty-edge': 'not-the-secret'
      }
    });

    expect(response.statusCode).toBe(401);
  });

  it('accepts a request that carries the edge assertion', async () => {
    context = await createTestContext({ EDGE_ASSERTION: 'the-edge-secret' });

    const response = await context.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        'remote-user': 'pangolin-user-1',
        'remote-user-id': 'pangolin-record-1',
        'remote-name': 'Ada',
        'x-playliberty-edge': 'the-edge-secret'
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ displayName: 'Ada' });
  });

  it.each(['GET', 'PUT'] as const)(
    'refuses %s on the exchange path without identity',
    async method => {
      context = await createTestContext({ EDGE_ASSERTION: 'the-edge-secret' });

      const response = await context.app.inject({
        method,
        url: '/auth/exchange',
        headers: { 'x-playliberty-edge': 'the-edge-secret' }
      });

      expect(response.statusCode).toBe(401);
    }
  );

  it('lets the refresh POST through without identity', async () => {
    context = await createTestContext(
      { EDGE_ASSERTION: 'the-edge-secret' },
      { pangolin: null }
    );

    const response = await context.app.inject({
      method: 'POST',
      url: '/auth/refresh',
      headers: {
        'content-type': 'application/json',
        'x-playliberty-edge': 'the-edge-secret',
        'x-playliberty-client': 'mobile'
      },
      payload: JSON.stringify({ refresh_token: 'unknown' })
    });

    /* No Integration API is configured, so the route's own 503 is the proof the
     * hook let the request reach it. */
    expect(response.statusCode).toBe(503);
  });

  it.each(['GET', 'PUT'] as const)(
    'refuses %s on the refresh path without identity',
    async method => {
      context = await createTestContext({ EDGE_ASSERTION: 'the-edge-secret' });

      const response = await context.app.inject({
        method,
        url: '/auth/refresh',
        headers: { 'x-playliberty-edge': 'the-edge-secret' }
      });

      expect(response.statusCode).toBe(401);
    }
  );

  it('still exempts the health endpoints when an assertion is configured', async () => {
    context = await createTestContext({ EDGE_ASSERTION: 'the-edge-secret' });

    const response = await context.app.inject({
      method: 'GET',
      url: '/healthz'
    });

    expect(response.statusCode).toBe(200);
  });
});
