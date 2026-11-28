import type { FastifyInstance } from 'fastify';

import { ClientReportSchema, endpoints } from '@playliberty/contracts';

import type { AppContext } from '../../../shared/context.js';
import { parseBody, sendInvalidRequest } from '../../../shared/problem.js';
import { registerEndpoint } from '../../../shared/registerEndpoint.js';

import { storeClientReport } from '../service/clientReportService.js';

/* The release app's one upload. Identity and CSRF are the pipeline's; the body
 * is the contract's; the account is the edge's, never the body's. */
export function registerDiagnosticRoutes(
  app: FastifyInstance,
  context: AppContext
): void {
  registerEndpoint(app, endpoints.clientReport, async (request, reply) => {
    const parsed = parseBody(ClientReportSchema, request.body);

    if (!parsed.success) {
      return sendInvalidRequest(reply);
    }

    storeClientReport(
      context.database,
      request.account.id,
      parsed.data,
      new Date(context.now()).toISOString()
    );

    return reply.code(202).send({ id: parsed.data.id });
  });
}
