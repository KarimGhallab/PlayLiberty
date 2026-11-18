import { randomUUID } from 'node:crypto';

import type {
  IPangolinClient,
  MintedResourceAccessToken
} from '../../../shared/pangolin.js';

/* The local issuer: a development process or the test harness mints
 * process-local UUIDs, so the mobile flow writes the same credential rows
 * without the edge's integration API. */
export class LocalPangolinClient implements IPangolinClient {
  public async mintResourceAccessToken(): Promise<MintedResourceAccessToken> {
    return { id: randomUUID(), secret: randomUUID() };
  }

  public async deleteResourceAccessToken(): Promise<void> {
    return Promise.resolve();
  }
}
