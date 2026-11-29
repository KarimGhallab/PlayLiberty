import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

import { ApiError, currentAccountQuery } from '@playliberty/api-client';

import { NeedsProvisioningError } from '../credentialed/credentialed';

/* A 4xx is the server's answer, not a transient fault: only a 5xx or an
 * unreached server retries. */
const MAX_RETRIES = 3;

export function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.status < 500) {
    return false;
  }

  return failureCount < MAX_RETRIES;
}

/** The app's one server-state owner. A refused credential ends the session
 * rather than leaving a broken screen over a token the app no longer holds. */
export function createAppQueryClient(onRefused: () => void): QueryClient {
  const refuse = (error: Error): void => {
    if (error instanceof NeedsProvisioningError) {
      onRefused();
    }

    /* A role refusal means the client's copy is stale; re-read it so the
     * controls match the server before the next action. */
    if (error instanceof ApiError && error.status === 403) {
      void client.invalidateQueries({
        queryKey: currentAccountQuery.queryKey
      });
    }
  };

  const client = new QueryClient({
    defaultOptions: { queries: { retry: shouldRetry } },
    queryCache: new QueryCache({ onError: refuse }),
    mutationCache: new MutationCache({ onError: refuse })
  });

  return client;
}
