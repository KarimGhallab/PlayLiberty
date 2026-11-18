import type { IPangolinClient } from '../../../../shared/pangolin.js';

import type { Config } from '../../../../platform/config/types.js';
import { LocalPangolinClient } from '../LocalPangolinClient.js';
import { PangolinClient } from '../PangolinClient/PangolinClient.js';

/* The one selection rule: configured Pangolin wins, development without it
 * gets the local issuer, and every other runtime gets no issuer. Production
 * never silently falls back to a local token. */
export function createPangolinClient(config: Config): IPangolinClient | null {
  if (config.pangolin !== null) {
    return new PangolinClient(config.pangolin);
  }

  return config.runtime === 'development' ? new LocalPangolinClient() : null;
}
