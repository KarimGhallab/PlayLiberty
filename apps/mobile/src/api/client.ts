import { configureApiClient, createTransport } from '@playliberty/api-client';

import { mobileSession } from '../auth/session/session';
import { apiBaseUrl } from './apiBaseUrl';
import type { ApiFailure } from './tokenAdapter/tokenAdapter';
import { tokenAdapter } from './tokenAdapter/tokenAdapter';

/** Binds the shared API client to the mobile transport. The root layout calls
 * this once; failed requests reach the diagnostics runtime through `onFailure`. */
export function configureMobileApiClient(
  onFailure: (failure: ApiFailure) => void
): void {
  configureApiClient(
    createTransport({
      baseUrl: apiBaseUrl(),
      client: 'mobile',
      adapter: tokenAdapter({
        readToken: () => mobileSession.accessToken(),
        renewToken: refused => mobileSession.renewAccessToken(refused),
        onFailure
      })
    })
  );
}
