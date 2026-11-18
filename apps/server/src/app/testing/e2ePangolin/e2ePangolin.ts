import type { IPangolinClient } from '../../../shared/pangolin.js';

import { LocalPangolinClient } from '../../../features/auth/pangolin/LocalPangolinClient.js';

/* The edge's integration API, faked: the harness provisions without Pangolin,
 * through the same local issuer a development process uses. */
export function createE2ePangolin(): IPangolinClient {
  return new LocalPangolinClient();
}
