import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError, currentAccountQuery } from '@playliberty/api-client';

import { queryClient } from './queryClient';

function failing(error: Error): () => Promise<never> {
  return async () => {
    throw error;
  };
}

afterEach(() => {
  queryClient.clear();
  vi.restoreAllMocks();
});

describe('the web query client', () => {
  it('invalidates the current account when a mutation answers 403', async () => {
    const invalidate = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockResolvedValue(undefined);
    const mutation = queryClient.getMutationCache().build(queryClient, {
      mutationFn: failing(new ApiError(403, null)),
      retry: 0,
      gcTime: Infinity
    });

    await expect(mutation.execute(undefined)).rejects.toBeInstanceOf(ApiError);
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: currentAccountQuery.queryKey
    });
  });

  it('does not invalidate the current account for an ordinary failure', async () => {
    const invalidate = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockResolvedValue(undefined);
    const mutation = queryClient.getMutationCache().build(queryClient, {
      mutationFn: failing(new ApiError(500, null)),
      retry: 0,
      gcTime: Infinity
    });

    await expect(mutation.execute(undefined)).rejects.toBeInstanceOf(ApiError);
    expect(invalidate).not.toHaveBeenCalled();
  });
});
