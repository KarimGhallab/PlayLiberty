import type { FastifyReply, FastifyRequest } from 'fastify';

import { UserRole } from '@playliberty/contracts';

import { audit } from '../../shared/audit.js';
import type { AppContext } from '../../shared/context.js';
import type { OrgUser } from '../../shared/pangolin.js';
import { sendRoleUnavailable } from '../../shared/refusal.js';

/* The fresh role is the only authorization value. The stored column is an
 * audit trail, never a cache, so every guarded request asks Pangolin. */

export class MultipleKnownRolesError extends Error {
  constructor() {
    super('Pangolin returned more than one known role');
    this.name = 'MultipleKnownRolesError';
  }
}

/* Admin needs the flag. Member and Demo are named. Unknown entries, including
 * an Admin without the flag and a flagged non-Admin, are ignored. */
export function roleFromOrgUser(user: OrgUser): UserRole {
  const known = new Set<UserRole>();

  if (user.roles.some(role => role.name === 'Admin' && role.isAdmin === true)) {
    known.add(UserRole.Admin);
  }

  if (user.roles.some(role => role.name === 'Member')) {
    known.add(UserRole.Member);
  }

  if (user.roles.some(role => role.name === 'Demo')) {
    known.add(UserRole.Demo);
  }

  if (known.size > 1) {
    throw new MultipleKnownRolesError();
  }

  return known.values().next().value ?? UserRole.Demo;
}

function requestPath(request: FastifyRequest): string {
  const [path] = request.url.split('?');
  return path ?? request.url;
}

function refuse(request: FastifyRequest, reason: string): null {
  audit(request.log, {
    action: 'role_read',
    outcome: 'refused',
    reason,
    path: requestPath(request),
    account: request.account?.id
  });

  return null;
}

/* The read seam. It answers a role or null, and it never writes the reply, so
 * an entry can ask it after the access check. */
export async function readRequestRole(
  context: AppContext,
  request: FastifyRequest
): Promise<UserRole | null> {
  const pangolinUserId = request.forwardedPangolinUserId;

  if (pangolinUserId === null) {
    return refuse(request, 'record_id_missing');
  }

  if (context.pangolin === null) {
    return refuse(request, 'source_unconfigured');
  }

  try {
    return roleFromOrgUser(
      await context.pangolin.readOrgUser({ pangolinUserId })
    );
  } catch (error) {
    request.log.warn({ err: error }, 'the role read failed');
    return refuse(request, 'source_unavailable');
  }
}

/* The reply-writing wrapper for the routes that do not have an access target,
 * such as `/me` and the egress. */
export async function resolveRequestRole(
  context: AppContext,
  request: FastifyRequest,
  reply: FastifyReply
): Promise<UserRole | null> {
  const role = await readRequestRole(context, request);

  if (role === null) {
    sendRoleUnavailable(reply);
  }

  return role;
}
