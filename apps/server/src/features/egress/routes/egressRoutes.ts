import type { FastifyInstance } from 'fastify';

import { ProblemCode, RoleAction, endpoints } from '@playliberty/contracts';

import { createAccess } from '../../../shared/access/createAccess.js';
import { RoleEntryOutcome } from '../../../shared/access/entry/entry.js';
import { sendHiddenRoleEntryRefusal } from '../../../shared/access/roleRefusal.js';
import type { AppContext } from '../../../shared/context.js';
import { sendProblem } from '../../../shared/problem.js';
import { Refusal, sendRefusal } from '../../../shared/refusal.js';
import { registerEndpoint } from '../../../shared/registerEndpoint.js';

import {
  checkEgress,
  readEgress,
  reconcileEgress,
  switchEgress
} from '../service/egressService.js';

/* The egress is operator information: a non-admin gets the same not-found a
 * missing route would give, so the surface does not announce itself. */
export function registerEgressRoutes(
  app: FastifyInstance,
  context: AppContext
): void {
  const entrypoint = createAccess(context);

  registerEndpoint(app, endpoints.egress, async (request, reply) => {
    const entry = await entrypoint.roleEntry(
      request,
      RoleAction.ManageEgress,
      () => null
    );

    if (entry.outcome !== RoleEntryOutcome.Granted) {
      return sendHiddenRoleEntryRefusal(reply, entry);
    }

    const agentReachable = await reconcileEgress(
      context.database,
      context.egressAgent
    );

    return reply.send({
      agentReachable,
      configs: readEgress(context.database)
    });
  });

  registerEndpoint<{ Params: { name: string } }>(
    app,
    endpoints.switchEgress,
    async (request, reply) => {
      const entry = await entrypoint.roleEntry(
        request,
        RoleAction.ManageEgress,
        () => null
      );

      if (entry.outcome !== RoleEntryOutcome.Granted) {
        return sendHiddenRoleEntryRefusal(reply, entry);
      }

      const result = await switchEgress(
        context.database,
        context.egressAgent,
        request.params.name
      );

      if (result.outcome === 'config_unknown') {
        return sendRefusal(reply, Refusal.NotFound);
      }

      /* The agent was asked and refused: the active row is untouched, and the
       * page carries the agent's fixed sentence. */
      if (result.outcome === 'switch_failed') {
        return sendProblem(reply, {
          status: 502,
          code: ProblemCode.EgressSwitchFailed,
          title: 'Switch Failed',
          detail: result.message
        });
      }

      /* An unreachable agent is still an answer the page can draw: the rows
       * stay as they were and the control reports the failure. */
      if (result.outcome === 'agent_unreachable') {
        return reply.send({
          agentReachable: false,
          configs: readEgress(context.database)
        });
      }

      return reply.send(result.read);
    }
  );

  registerEndpoint(app, endpoints.checkEgress, async (request, reply) => {
    const entry = await entrypoint.roleEntry(
      request,
      RoleAction.ManageEgress,
      () => null
    );

    if (entry.outcome !== RoleEntryOutcome.Granted) {
      return sendHiddenRoleEntryRefusal(reply, entry);
    }

    const result = await checkEgress(context.database, context.egressAgent);

    if (result.outcome === 'agent_unreachable') {
      return reply.send({
        agentReachable: false,
        configs: readEgress(context.database)
      });
    }

    return reply.send(result.read);
  });
}
