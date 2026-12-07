import type { LiveEvent } from '@playliberty/contracts';
import type { IEgressAgentClient, IYoutubeClient } from '@playliberty/youtube';

import type { Config } from '../platform/config/types.js';
import type { DatabaseHandle } from '../platform/database/client.js';
import type { MediaPaths } from '../platform/media/mediaPaths.js';
import type { EventBus } from './events/eventBus/EventBus.js';
import type { ListingGate } from './listingGate.js';
import type { IPangolinClient } from './pangolin.js';
import type { IProvisioningCodes } from './provisioning.js';

/*
 * Everything a feature may reach, in one shape, so a new need is visible here:
 * `youtube` the source seam, `events` the bus, `kickDownloads` a callback.
 */
export interface AppContext {
  config: Config;
  database: DatabaseHandle;
  mediaPaths: MediaPaths;
  youtube: IYoutubeClient;
  /* The one gate every source listing takes a slot through. */
  listingGate: ListingGate;
  /* The egress agent: the pool and the loaded config, never a policy. */
  egressAgent: IEgressAgentClient;
  kickDownloads: () => void;
  events: EventBus<LiveEvent>;
  /* The mobile client's token issuer, or null when the instance does not serve
   * the app. */
  pangolin: IPangolinClient | null;
  /* The short-lived provisioning codes and the exchange's rate limit. */
  provisioning: IProvisioningCodes;
  /* The one clock the credential lifetimes are read from, so a test can move
   * time without waiting. */
  now: () => number;
}
