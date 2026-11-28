import type { FastifyRequest } from 'fastify';

import type { PlaylistAccess } from '@playliberty/contracts';
import { RoleAction, type UserRole, roleAllows } from '@playliberty/contracts';

import type { DatabaseHandle } from '../../../platform/database/client.js';
import { resolvePlaylistAccess } from '../playlistAccess/playlistAccess.js';
import { AccessNeed, satisfies } from '../rule.js';
import { canAccountWriteTrack } from '../trackAccess.js';

export { AccessNeed };

/* The entry seam: every playlist- or track-scoped entry goes through it, so a
 * denial is structural. The rule it asks lives in `rule.ts`. */

export enum EntryOutcome {
  Granted = 'granted',
  Denied = 'denied'
}

export type Entry<Result> =
  | { readonly outcome: EntryOutcome.Granted; readonly value: Result }
  | { readonly outcome: EntryOutcome.Denied };

export enum RoleEntryOutcome {
  Granted = 'granted',
  Denied = 'denied',
  Forbidden = 'forbidden',
  Unavailable = 'unavailable'
}

export type RoleEntry<Result> =
  | {
      readonly outcome: RoleEntryOutcome.Granted;
      readonly value: Result;
      readonly role: UserRole;
    }
  | { readonly outcome: RoleEntryOutcome.Denied }
  | { readonly outcome: RoleEntryOutcome.Forbidden; readonly role: UserRole }
  | { readonly outcome: RoleEntryOutcome.Unavailable };

/* The fresh role, read behind the seam. A null answer is already audited. */
export interface RoleSource {
  readonly read: (request: FastifyRequest) => Promise<UserRole | null>;
}

export interface EntryOptions {
  readonly database: DatabaseHandle;
  readonly roleSource: RoleSource;
}

/* The one interface a route uses. It names the action and the handler, and it
 * never receives the Role or the reader that produces it. */
export interface Access {
  readonly readRole: (request: FastifyRequest) => Promise<UserRole | null>;
  roleEntry<Result>(
    request: FastifyRequest,
    action: RoleAction,
    handler: () => Result | Promise<Result>
  ): Promise<RoleEntry<Result>>;
  playlistRoleEntry<Result>(
    request: FastifyRequest,
    playlistId: string,
    accountId: string,
    need: AccessNeed,
    action: RoleAction,
    handler: (access: PlaylistAccess) => Result | Promise<Result>
  ): Promise<RoleEntry<Result>>;
  trackRoleEntry<Result>(
    request: FastifyRequest,
    trackId: string,
    accountId: string,
    action: RoleAction,
    handler: () => Result | Promise<Result>
  ): Promise<RoleEntry<Result>>;
}

/* The handler gets the resolved level, so a view it builds cannot disagree with
 * the check. */
export function playlistEntry<Result>(
  database: DatabaseHandle,
  playlistId: string,
  accountId: string,
  need: AccessNeed,
  handler: (access: PlaylistAccess) => Result
): Entry<Result> {
  const access = resolvePlaylistAccess(database, playlistId, accountId);

  if (access === null || !satisfies(access, need)) {
    return { outcome: EntryOutcome.Denied };
  }

  return { outcome: EntryOutcome.Granted, value: handler(access) };
}

/* A track has no level of its own, so a write is the only need it asks for. */
export function trackEntry<Result>(
  database: DatabaseHandle,
  trackId: string,
  accountId: string,
  handler: () => Result
): Entry<Result> {
  return canAccountWriteTrack(database, trackId, accountId)
    ? { outcome: EntryOutcome.Granted, value: handler() }
    : { outcome: EntryOutcome.Denied };
}

async function withRole<Result>(
  roleSource: RoleSource,
  request: FastifyRequest,
  action: RoleAction,
  handler: () => Result | Promise<Result>
): Promise<RoleEntry<Result>> {
  const role = await roleSource.read(request);

  if (role === null) {
    return { outcome: RoleEntryOutcome.Unavailable };
  }

  if (!roleAllows(role, action)) {
    return { outcome: RoleEntryOutcome.Forbidden, role };
  }

  return {
    outcome: RoleEntryOutcome.Granted,
    value: await handler(),
    role
  };
}

/* The access check runs before the role read. The handler receives the level,
 * so the operation cannot ask for a second access decision. */
export function createEntry({ database, roleSource }: EntryOptions): Access {
  return {
    readRole: request => roleSource.read(request),
    roleEntry: (request, action, handler) =>
      withRole(roleSource, request, action, handler),
    playlistRoleEntry: async (
      request,
      playlistId,
      accountId,
      need,
      action,
      handler
    ) => {
      const access = resolvePlaylistAccess(database, playlistId, accountId);

      if (access === null || !satisfies(access, need)) {
        return { outcome: RoleEntryOutcome.Denied };
      }

      return withRole(roleSource, request, action, () => handler(access));
    },
    trackRoleEntry: async (request, trackId, accountId, action, handler) => {
      if (!canAccountWriteTrack(database, trackId, accountId)) {
        return { outcome: RoleEntryOutcome.Denied };
      }

      return withRole(roleSource, request, action, handler);
    }
  };
}
