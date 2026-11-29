import type { FastifyInstance } from 'fastify';

import { PageQuerySchema, endpoints } from '@playliberty/contracts';

import { createAccess } from '../../../shared/access/createAccess.js';
import { audit } from '../../../shared/audit.js';
import type { AppContext } from '../../../shared/context.js';
import { parseBody, sendValidationFailed } from '../../../shared/problem.js';
import { sendRoleUnavailable } from '../../../shared/refusal.js';
import { registerEndpoint } from '../../../shared/registerEndpoint.js';

import {
  listAccountSummaries,
  recordObservedRole,
  toAccountView
} from '../accountService.js';

export function registerAccountRoutes(
  app: FastifyInstance,
  context: AppContext
): void {
  const entrypoint = createAccess(context);

  registerEndpoint(app, endpoints.currentAccount, async (request, reply) => {
    const role = await entrypoint.readRole(request);

    if (role === null) {
      return sendRoleUnavailable(reply);
    }

    if (recordObservedRole(context.database, request.account.id, role)) {
      audit(request.log, {
        action: 'role_assigned',
        outcome: 'allowed',
        account: request.account.id,
        role
      });
    }

    return reply.send(toAccountView(request.account, role));
  });

  registerEndpoint(app, endpoints.accounts, async (request, reply) => {
    const parsed = parseBody(PageQuerySchema, request.query);

    if (!parsed.success) {
      return sendValidationFailed(reply, parsed.issues);
    }

    return reply.send(
      listAccountSummaries(context.database, {
        limit: parsed.data.limit,
        offset: parsed.data.offset
      })
    );
  });
}
