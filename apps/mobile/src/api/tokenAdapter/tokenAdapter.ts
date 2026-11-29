import type {
  TransportAdapter,
  TransportRequest
} from '@playliberty/api-client';
import { REQUEST_ID_HEADER } from '@playliberty/contracts';

import type { AccessToken } from '../credentialed/credentialed';
import {
  NeedsProvisioningError,
  credentialHeaders
} from '../credentialed/credentialed';

/* A failed request the diagnostics trail can name without a token or a query. */
export interface ApiFailure {
  readonly method: string;
  readonly path: string;
  readonly status: number;
  readonly requestId: string | null;
}

export interface TokenAdapterOptions {
  readonly readToken: () => Promise<AccessToken | null>;
  readonly renewToken: (refused: AccessToken) => Promise<AccessToken | null>;
  readonly onFailure?: (failure: ApiFailure) => void;
}

function attempt(
  token: AccessToken,
  request: TransportRequest
): Promise<Response> {
  const headers = new Headers(request.init.headers);

  for (const [name, value] of Object.entries(credentialHeaders(token))) {
    headers.set(name, value);
  }

  return fetch(request.url, { ...request.init, headers });
}

function requestPath(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url.split('?')[0] ?? url;
  }
}

function notifyFailure(
  request: TransportRequest,
  response: Response,
  onFailure: TokenAdapterOptions['onFailure']
): void {
  if (onFailure === undefined || response.ok) {
    return;
  }

  onFailure({
    method: request.init.method ?? 'GET',
    path: requestPath(request.url),
    status: response.status,
    requestId: response.headers.get(REQUEST_ID_HEADER)
  });
}

export function tokenAdapter(options: TokenAdapterOptions): TransportAdapter {
  return {
    async send(request) {
      const token = await options.readToken();

      if (token === null) {
        throw new NeedsProvisioningError();
      }

      const response = await attempt(token, request);

      if (response.status !== 401) {
        notifyFailure(request, response, options.onFailure);
        return response;
      }

      let renewed: AccessToken | null;

      try {
        renewed = await options.renewToken(token);
      } catch (error) {
        notifyFailure(request, response, options.onFailure);
        throw error;
      }

      if (renewed === null) {
        notifyFailure(request, response, options.onFailure);
        throw new NeedsProvisioningError();
      }

      const retry = await attempt(renewed, request);
      notifyFailure(request, retry, options.onFailure);

      return retry;
    }
  };
}
