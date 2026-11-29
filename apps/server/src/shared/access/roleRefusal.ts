import type { FastifyReply } from 'fastify';

import {
  Refusal,
  sendForbidden,
  sendRefusal,
  sendRoleUnavailable
} from '../refusal.js';
import { RoleEntryOutcome } from './entry/entry.js';
import type { RoleEntry } from './entry/entry.js';

/* One route-facing mapping for a role entry. The entry owns the order and the
 * refusal; this owns the three refusal documents a route must send. */
export function sendRoleEntryRefusal(
  reply: FastifyReply,
  entry: RoleEntry<unknown>
): FastifyReply {
  switch (entry.outcome) {
    case RoleEntryOutcome.Denied:
      return sendRefusal(reply, entry.refusal);
    case RoleEntryOutcome.Forbidden:
      return sendForbidden(reply, entry.role);
    case RoleEntryOutcome.Unavailable:
      return sendRoleUnavailable(reply);
    case RoleEntryOutcome.Granted:
      throw new Error('a granted entry is not a refusal');
  }
}

/* The hidden surface answers a denial and a vanished route the same way, so a
 * non-admin cannot learn that the surface exists. */
export function sendHiddenRoleEntryRefusal(
  reply: FastifyReply,
  entry: RoleEntry<unknown>
): FastifyReply {
  switch (entry.outcome) {
    case RoleEntryOutcome.Denied:
    case RoleEntryOutcome.Forbidden:
      return sendRefusal(reply, Refusal.NotFound);
    case RoleEntryOutcome.Unavailable:
      return sendRoleUnavailable(reply);
    case RoleEntryOutcome.Granted:
      throw new Error('a granted entry is not a refusal');
  }
}
