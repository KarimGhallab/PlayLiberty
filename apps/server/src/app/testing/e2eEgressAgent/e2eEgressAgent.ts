import type {
  EgressAgentStatus,
  EgressCheckFacts,
  FetchedTrack,
  IEgressAgentClient,
  YoutubeSource
} from '@playliberty/youtube';
import {
  EgressConfigUnknownError,
  EgressSwitchFailedError
} from '@playliberty/youtube';

/* The host's agent is absent from a harness run, so the console reads a pool
 * and switches it in-process. One exit refuses, so the refusal path is visible
 * without a host tunnel. */
const LOADED_SINCE = '2026-11-16T00:00:00.000Z';
const REFUSED_NAME = '03-US-480';
const REFUSAL_SENTENCE = 'The exit refused the switch.';

interface FakeExit {
  name: string;
  endpoint: string;
  exitIp: string;
}

const EXITS: readonly FakeExit[] = [
  {
    name: '01-FR-634',
    endpoint: '198.51.100.1:51820',
    exitIp: '185.0.0.9'
  },
  {
    name: '02-CH-264',
    endpoint: '198.51.100.2:51820',
    exitIp: '185.0.0.10'
  },
  {
    name: '03-US-480',
    endpoint: '198.51.100.3:51820',
    exitIp: '185.0.0.11'
  }
];

const INITIAL_ACTIVE = '01-FR-634';

function exitNamed(name: string): FakeExit {
  const exit = EXITS.find(entry => entry.name === name);

  if (exit === undefined) {
    throw new EgressConfigUnknownError(name);
  }

  return exit;
}

function factsOf(name: string): EgressCheckFacts {
  return {
    handshake: true,
    listing: true,
    exitIp: exitNamed(name).exitIp,
    failure: null,
    active: name
  };
}

export function createE2eEgressAgent(): IEgressAgentClient {
  let active = INITIAL_ACTIVE;

  const status = (): EgressAgentStatus => ({
    pool: EXITS.map(exit => ({ name: exit.name, endpoint: exit.endpoint })),
    active,
    loadedSince: LOADED_SINCE
  });

  return {
    status: async (): Promise<EgressAgentStatus> => status(),

    switch: async (name?: string): Promise<EgressCheckFacts> => {
      if (name === undefined) {
        return factsOf(active);
      }

      exitNamed(name);

      if (name === REFUSED_NAME) {
        throw new EgressSwitchFailedError(REFUSAL_SENTENCE);
      }

      active = name;

      return factsOf(active);
    },

    check: async (): Promise<EgressCheckFacts> => factsOf(active),

    /* The policy's rotation: every pool name applies, so a failed download
     * cannot wedge the fake on a switch it refuses. */
    applyConfig: async (name: string): Promise<EgressAgentStatus> => {
      active = exitNamed(name).name;

      return status();
    },

    /* The console never lists or downloads; a harness run that does has
     * misconfigured its YouTube transport. */
    list: async (): Promise<YoutubeSource> => {
      throw new Error('The fake egress agent does not list sources.');
    },

    fetchTrack: async (): Promise<FetchedTrack> => {
      throw new Error('The fake egress agent does not fetch tracks.');
    }
  };
}
