import type { Problem } from '@playliberty/contracts';

/* A non-ok response, with the server's problem document when it sent one and
 * the request id the log line carries. */
export class ApiError extends Error {
  readonly status: number;
  readonly problem: Problem | null;
  readonly requestId: string | null;

  constructor(
    status: number,
    problem: Problem | null,
    requestId: string | null = null
  ) {
    super(problem?.title ?? `Request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.problem = problem;
    this.requestId = requestId;
  }
}
