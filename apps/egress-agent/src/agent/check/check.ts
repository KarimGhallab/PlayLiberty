import type { EgressCheckFacts, YoutubeSource } from '@playliberty/youtube';
import { SourceFailureKind, classifySourceFailure } from '@playliberty/youtube';

export interface CheckDeps {
  /* The loaded config; a check never changes it. */
  active: () => string | null;
  listSource: () => Promise<YoutubeSource>;
  readExitIp: () => Promise<string | null>;
  readHandshake: () => Promise<boolean | null>;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/*
 * A check is the config's facts: handshake, exit address, one listing
 * extraction. The server decides; a carried tunnel is up despite an old handshake.
 */
export async function checkActive(deps: CheckDeps): Promise<EgressCheckFacts> {
  const handshake = await deps.readHandshake();
  const exitIp = await deps.readExitIp();

  let listing = true;
  let failure: SourceFailureKind | null = null;

  try {
    await deps.listSource();
  } catch (error) {
    listing = false;
    failure = classifySourceFailure(messageOf(error));
  }

  return {
    handshake,
    listing,
    exitIp,
    failure,
    active: deps.active()
  };
}
