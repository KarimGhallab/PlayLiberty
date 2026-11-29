import type { IPangolinClient } from '../../../../shared/pangolin.js';

import type { Config } from '../../../../platform/config/types.js';
import { LocalPangolinClient } from '../LocalPangolinClient.js';
import { PangolinClient } from '../PangolinClient/PangolinClient.js';

/* Configured Pangolin wins; development without it gets the local issuer;
 * every other runtime gets none, so production never falls back to a local token. */
export function createPangolinClient(config: Config): IPangolinClient | null {
  if (config.pangolin !== null) {
    return new PangolinClient(config.pangolin);
  }

  return config.runtime === 'development'
    ? new LocalPangolinClient(config.devUserRole)
    : null;
}
