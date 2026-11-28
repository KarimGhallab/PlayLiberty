import { MutationCache, QueryClient } from '@tanstack/react-query';

import { ApiError, currentAccountQuery } from '@playliberty/api-client';

/*
 * A 4xx is the server's answer, not a transient fault: a revoked share's `404`
 * must reach the gone state at once. Only a 5xx or an unreached server retries.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) =>
        !(error instanceof ApiError && error.status < 500) && failureCount < 3
    }
  },
  /* A role refusal means the client's copy is stale; re-read it so the
   * controls match the server. */
  mutationCache: new MutationCache({
    onError: error => {
      if (error instanceof ApiError && error.status === 403) {
        void queryClient.invalidateQueries({
          queryKey: currentAccountQuery.queryKey
        });
      }
    }
  })
});
