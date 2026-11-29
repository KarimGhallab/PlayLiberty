import { afterEach, describe, expect, it } from 'vitest';

import { EgressStatus, UserRole } from '@playliberty/contracts';
import {
  EgressConfigUnknownError,
  EgressSwitchFailedError
} from '@playliberty/youtube';

import type { TestContext } from '../createTestContext.js';
import { createTestContext } from '../createTestContext.js';
import { TestPangolinClient } from '../testPangolin.js';
import { createE2eEgressAgent } from './e2eEgressAgent.js';

const ADMIN = {
  'remote-user': 'admin-user',
  'remote-user-id': 'admin-user',
  'x-playliberty-client': 'test'
};

let context: TestContext | undefined;

afterEach(async () => {
  await context?.cleanup();
  context = undefined;
});

describe('the E2E fake egress agent', () => {
  it('lists three exits with the first active', async () => {
    const status = await createE2eEgressAgent().status();

    expect(status.pool.map(exit => exit.name)).toEqual([
      '01-FR-634',
      '02-CH-264',
      '03-US-480'
    ]);
    expect(status.active).toBe('01-FR-634');
  });

  it('switches a standby and reports its own exit address', async () => {
    const agent = createE2eEgressAgent();

    const facts = await agent.switch('02-CH-264');

    expect(facts).toMatchObject({
      active: '02-CH-264',
      exitIp: '185.0.0.10',
      handshake: true,
      listing: true,
      failure: null
    });
    await expect(agent.status()).resolves.toMatchObject({
      active: '02-CH-264'
    });
    await expect(agent.check()).resolves.toMatchObject({
      active: '02-CH-264',
      exitIp: '185.0.0.10'
    });
  });

  it('refuses the third exit and keeps the active one', async () => {
    const agent = createE2eEgressAgent();

    await expect(agent.switch('03-US-480')).rejects.toThrow(
      'The exit refused the switch.'
    );
    await expect(agent.switch('03-US-480')).rejects.toBeInstanceOf(
      EgressSwitchFailedError
    );
    await expect(agent.status()).resolves.toMatchObject({
      active: '01-FR-634'
    });

    /* The rotation primitive can load it, but the switch still refuses. */
    await agent.applyConfig('03-US-480', 1);
    await expect(agent.switch('03-US-480')).rejects.toThrow(
      'The exit refused the switch.'
    );
  });

  it('applies any pool exit for a rotation', async () => {
    const agent = createE2eEgressAgent();

    await expect(agent.applyConfig('03-US-480', 1)).resolves.toMatchObject({
      active: '03-US-480'
    });
    await expect(agent.applyConfig('02-CH-264', 1)).resolves.toMatchObject({
      active: '02-CH-264'
    });
    await expect(agent.applyConfig('04-NO-000', 1)).rejects.toBeInstanceOf(
      EgressConfigUnknownError
    );
  });

  it('refuses the source methods the console does not use', async () => {
    const agent = createE2eEgressAgent();

    await expect(
      agent.list('https://www.youtube.com/watch?v=abc')
    ).rejects.toThrow(/does not list/);
    await expect(
      agent.fetchTrack({
        videoId: 'abc',
        tempDir: '/tmp',
        skipNonMusic: true,
        download: {
          concurrency: 1,
          sleepRequests: 0,
          sleepIntervalMin: 0,
          sleepIntervalMax: 0,
          limitRate: '5M',
          retries: 1,
          fragmentRetries: 1,
          fileAccessRetries: 1,
          socketTimeout: 30
        },
        timeoutMs: 1000
      })
    ).rejects.toThrow(/does not fetch/);
  });
});

describe('the fake through the egress routes', () => {
  it('reads the pool, moves the marker, and reports the refusal', async () => {
    context = await createTestContext(
      {},
      {
        egressAgent: createE2eEgressAgent(),
        pangolin: new TestPangolinClient({ 'admin-user': UserRole.Admin })
      }
    );

    const read = await context.app.inject({
      method: 'GET',
      url: '/api/v1/egress',
      headers: ADMIN
    });

    expect(read.statusCode).toBe(200);
    expect(read.json()).toMatchObject({ agentReachable: true });
    expect(
      read
        .json()
        .configs.map((config: { name: string; active: boolean }) => [
          config.name,
          config.active
        ])
    ).toEqual([
      ['01-FR-634', true],
      ['02-CH-264', false],
      ['03-US-480', false]
    ]);

    const switched = await context.app.inject({
      method: 'POST',
      url: '/api/v1/egress/02-CH-264/switch',
      headers: ADMIN
    });

    expect(switched.statusCode).toBe(200);
    expect(
      switched
        .json()
        .configs.find((config: { name: string }) => config.name === '02-CH-264')
    ).toMatchObject({
      active: true,
      status: EgressStatus.Ok,
      lastExitIp: '185.0.0.10'
    });
    expect(
      switched
        .json()
        .configs.find((config: { name: string }) => config.name === '01-FR-634')
    ).toMatchObject({ active: false });

    const refused = await context.app.inject({
      method: 'POST',
      url: '/api/v1/egress/03-US-480/switch',
      headers: ADMIN
    });

    expect(refused.statusCode).toBe(502);
    expect(refused.json()).toMatchObject({
      code: 'egress_switch_failed',
      detail: 'The exit refused the switch.'
    });

    const after = await context.app.inject({
      method: 'GET',
      url: '/api/v1/egress',
      headers: ADMIN
    });

    expect(after.json()).toMatchObject({ agentReachable: true });
    expect(
      after.json().configs.find((config: { active: boolean }) => config.active)
    ).toMatchObject({ name: '02-CH-264' });
  });
});
