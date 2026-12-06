import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';

import { EgressStatus } from '@playliberty/contracts';
import type {
  EgressAgentStatus,
  IEgressAgentClient,
  IYoutubeClient,
  YoutubeSource
} from '@playliberty/youtube';
import {
  EgressCircuitOpenError,
  EgressSourceUnavailableError,
  SourceFailureKind,
  YoutubeSourceKind,
  YoutubeVideoUnavailableError
} from '@playliberty/youtube';

import type { TestContext } from '../../../../app/testing/createTestContext.js';
import { createTestContext } from '../../../../app/testing/createTestContext.js';

import type { EgressConfigRow } from '../../../../platform/database/schema.js';
import { egressConfigs } from '../../../../platform/database/schema.js';
import { EgressPolicyClient } from './egressPolicy.js';

const POOL: EgressAgentStatus = {
  pool: [
    { name: '01-fr', endpoint: '185.0.0.1:51820' },
    { name: '02-ch', endpoint: '185.0.0.2:51820' },
    { name: '03-us', endpoint: '185.0.0.3:51820' }
  ],
  active: '01-fr',
  loadedSince: '2026-10-23T10:00:00.000Z'
};

const SOURCE: YoutubeSource = {
  kind: YoutubeSourceKind.Playlist,
  sourceId: 'PL1234567890abcdef',
  title: 'Evening Jazz',
  entries: []
};

interface Harness {
  policy: EgressPolicyClient;
  switched: string[];
  downloads: number;
  rows(): EgressConfigRow[];
}

let context: TestContext | undefined;

afterEach(async () => {
  await context?.cleanup();
  context = undefined;
});

async function harness(
  options: {
    list?: (active: string) => Promise<YoutubeSource>;
    failed?: string[];
    limit?: number;
    cooldownMs?: number;
  } = {}
): Promise<Harness> {
  let status = POOL;
  const switched: string[] = [];
  const counts = { downloads: 0 };
  const agent: IEgressAgentClient = {
    status: async () => status,
    switch: async () => {
      throw new Error('the policy does not switch');
    },
    check: async () => {
      throw new Error('the policy does not check');
    },
    applyConfig: async (name: string): Promise<EgressAgentStatus> => {
      switched.push(name);
      status = { ...status, active: name };

      return status;
    },
    list: async () => {
      throw new Error('the policy talks to the inner client');
    },
    fetchTrack: async () => {
      throw new Error('the policy talks to the inner client');
    }
  };
  const inner: IYoutubeClient = {
    listSource: async () => {
      if (options.list !== undefined) {
        return options.list(status.active);
      }

      throw new EgressSourceUnavailableError(SourceFailureKind.Blocked);
    },
    downloadTrack: async () => {
      counts.downloads += 1;
      throw new EgressSourceUnavailableError(SourceFailureKind.Blocked);
    },
    fetchThumbnail: async () => undefined
  };

  context = await createTestContext({}, { egressAgent: agent });

  for (const name of options.failed ?? []) {
    context.database.db
      .update(egressConfigs)
      .set({ status: EgressStatus.Failed })
      .where(eq(egressConfigs.name, name))
      .run();
  }

  const policy = new EgressPolicyClient(inner, {
    database: context.database,
    agent,
    failureLimit: options.limit ?? 5,
    switchCooldownMs: options.cooldownMs ?? 0,
    drainTimeoutMs: 60_000
  });

  return {
    policy,
    switched,
    get downloads(): number {
      return counts.downloads;
    },
    rows: (): EgressConfigRow[] =>
      context?.database.db.select().from(egressConfigs).all() ?? []
  };
}

function byName(rows: EgressConfigRow[]): Record<string, EgressConfigRow> {
  return Object.fromEntries(rows.map(row => [row.name, row]));
}

async function fail(policy: EgressPolicyClient, times: number): Promise<void> {
  for (let index = 0; index < times; index += 1) {
    await expect(
      policy.listSource('https://www.youtube.com/playlist?list=PL1')
    ).rejects.toBeInstanceOf(EgressSourceUnavailableError);
  }
}

describe('the egress rotation policy', () => {
  it('counts four failures, then rotates on the fifth and retries once', async () => {
    const h = await harness();

    await fail(h.policy, 4);
    expect(h.switched).toEqual([]);

    await fail(h.policy, 1);

    expect(h.switched).toEqual(['02-ch']);

    const rows = byName(h.rows());
    expect(rows['01-fr']).toMatchObject({
      status: EgressStatus.Failed,
      consecutiveFailures: 5,
      active: false
    });
    expect(rows['02-ch']).toMatchObject({
      status: EgressStatus.Failed,
      consecutiveFailures: 1,
      active: true
    });
  });

  it('resets the counter on a success and never switches', async () => {
    let calls = 0;
    const h = await harness({
      list: async () => {
        calls += 1;

        if (calls <= 4) {
          throw new EgressSourceUnavailableError(SourceFailureKind.Blocked);
        }

        return SOURCE;
      }
    });

    await fail(h.policy, 4);

    expect(
      await h.policy.listSource('https://www.youtube.com/playlist?list=PL1')
    ).toEqual(SOURCE);
    expect(h.switched).toEqual([]);

    const row = byName(h.rows())['01-fr'];
    expect(row).toMatchObject({
      status: EgressStatus.Ok,
      consecutiveFailures: 0
    });
    expect(row?.lastAttemptAt).not.toBeNull();
  });

  it('recovers an all-failed pool from the next listing without a manual switch', async () => {
    let calls = 0;
    const h = await harness({
      limit: 3,
      list: async () => {
        calls += 1;

        if (calls <= 8) {
          throw new EgressSourceUnavailableError(SourceFailureKind.Blocked);
        }

        return SOURCE;
      }
    });

    for (let index = 0; index < 4; index += 1) {
      await expect(
        h.policy.listSource('https://www.youtube.com/playlist?list=PL1')
      ).rejects.toBeInstanceOf(EgressSourceUnavailableError);
    }

    await expect(
      h.policy.listSource('https://www.youtube.com/playlist?list=PL1')
    ).rejects.toBeInstanceOf(EgressCircuitOpenError);

    expect(h.rows().every(row => row.status === EgressStatus.Failed)).toBe(
      true
    );

    await expect(
      h.policy.listSource('https://www.youtube.com/playlist?list=PL1')
    ).resolves.toEqual(SOURCE);

    expect(h.switched).toEqual(['02-ch', '03-us', '01-fr']);

    const rows = byName(h.rows());
    expect(rows['01-fr']).toMatchObject({
      active: true,
      status: EgressStatus.Ok,
      consecutiveFailures: 0,
      lastError: null
    });
    expect(rows['02-ch']?.status).toBe(EgressStatus.Failed);
    expect(rows['03-us']?.status).toBe(EgressStatus.Failed);
  });

  it('returns a previously failed config to rotation at the failure limit', async () => {
    const h = await harness({
      limit: 1,
      failed: ['02-ch'],
      list: async active => {
        if (active === '02-ch') {
          return SOURCE;
        }

        throw new EgressSourceUnavailableError(SourceFailureKind.Blocked);
      }
    });

    await expect(
      h.policy.listSource('https://www.youtube.com/playlist?list=PL1')
    ).resolves.toEqual(SOURCE);

    expect(h.switched).toEqual(['02-ch']);

    const rows = byName(h.rows());
    expect(rows['01-fr']).toMatchObject({
      active: false,
      status: EgressStatus.Failed,
      consecutiveFailures: 1
    });
    expect(rows['02-ch']).toMatchObject({
      active: true,
      status: EgressStatus.Ok,
      consecutiveFailures: 0
    });
    expect(rows['03-us']?.status).toBe(EgressStatus.Unknown);
  });

  it('exhausts the pool into an open circuit after every config fails', async () => {
    const h = await harness();

    /* Eight failed calls exhaust the pool: the first two configs reach five
     * consecutive failures each, and the circuit opens. */
    await fail(h.policy, 8);

    await expect(
      h.policy.listSource('https://www.youtube.com/playlist?list=PL1')
    ).rejects.toBeInstanceOf(EgressCircuitOpenError);

    expect(h.switched).toEqual(['02-ch', '03-us']);

    const rows = byName(h.rows());
    expect(rows['01-fr']?.consecutiveFailures).toBe(5);
    expect(rows['02-ch']?.consecutiveFailures).toBe(5);
    expect(rows['03-us']?.consecutiveFailures).toBe(1);
    expect(h.rows().every(row => row.status === EgressStatus.Failed)).toBe(
      true
    );
  });

  it('keeps a burst on the new config while the cooldown runs', async () => {
    const h = await harness({ cooldownMs: 60_000 });

    await fail(h.policy, 5);
    expect(h.switched).toEqual(['02-ch']);

    await fail(h.policy, 5);

    expect(h.switched).toEqual(['02-ch']);
    expect(byName(h.rows())['02-ch']).toMatchObject({
      active: true,
      status: EgressStatus.Failed
    });
  });

  it('does not ask the exit for a download while the circuit is open', async () => {
    const h = await harness();

    await fail(h.policy, 8);
    await expect(
      h.policy.listSource('https://www.youtube.com/playlist?list=PL1')
    ).rejects.toBeInstanceOf(EgressCircuitOpenError);

    await expect(
      h.policy.downloadTrack({
        videoId: 'jNQXAC9IVRw',
        outputPath: '/tmp/stored.m4a',
        tempDir: '/tmp',
        skipNonMusic: false
      })
    ).rejects.toBeInstanceOf(EgressCircuitOpenError);

    expect(h.downloads).toBe(0);
  });

  it('never counts a gone video as an exit failure', async () => {
    const h = await harness({
      list: async () => {
        throw new YoutubeVideoUnavailableError('jNQXAC9IVRw');
      }
    });

    await expect(
      h.policy.listSource('https://www.youtube.com/playlist?list=PL1')
    ).rejects.toBeInstanceOf(YoutubeVideoUnavailableError);

    expect(h.switched).toEqual([]);
    expect(byName(h.rows())['01-fr']).toMatchObject({
      consecutiveFailures: 0,
      status: EgressStatus.Unknown
    });
  });

  it('never counts an unavailable source as an exit failure', async () => {
    const h = await harness({
      list: async () => {
        throw new EgressSourceUnavailableError(SourceFailureKind.Unavailable);
      }
    });

    await expect(
      h.policy.listSource('https://www.youtube.com/playlist?list=PL1')
    ).rejects.toBeInstanceOf(EgressSourceUnavailableError);

    expect(h.switched).toEqual([]);
    expect(byName(h.rows())['01-fr']?.consecutiveFailures).toBe(0);
  });
});
