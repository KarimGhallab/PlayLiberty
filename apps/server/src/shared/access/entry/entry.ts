import type { FastifyRequest } from 'fastify';

import type { PlaylistAccess } from '@playliberty/contracts';
import { RoleAction, type UserRole, roleAllows } from '@playliberty/contracts';

import type { DatabaseHandle } from '../../../platform/database/client.js';
import type { PlaylistRefusal } from '../../refusal.js';
import { Refusal } from '../../refusal.js';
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

const grantBrand = Symbol('access-grant');

interface GrantBrand {
  readonly [grantBrand]: true;
}

/* A grant can only come from this module, so a service cannot be called with a
 * hand-made permission. The refusal is the need's, for a row that vanished
 * after the check. */
export interface PlaylistGrant extends GrantBrand {
  readonly accountId: string;
  readonly playlistId: string;
  readonly access: PlaylistAccess;
  readonly refusal: PlaylistRefusal;
}

export interface TrackGrant extends GrantBrand {
  readonly accountId: string;
  readonly trackId: string;
  readonly refusal: Refusal;
}

export type Entry<GrantType, RefusalType extends Refusal = Refusal> =
  | { readonly outcome: EntryOutcome.Granted; readonly grant: GrantType }
  | { readonly outcome: EntryOutcome.Denied; readonly refusal: RefusalType };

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
  | { readonly outcome: RoleEntryOutcome.Denied; readonly refusal: Refusal }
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
    handler: (grant: PlaylistGrant) => Result | Promise<Result>
  ): Promise<RoleEntry<Result>>;
  trackRoleEntry<Result>(
    request: FastifyRequest,
    trackId: string,
    accountId: string,
    action: RoleAction,
    handler: (grant: TrackGrant) => Result | Promise<Result>
  ): Promise<RoleEntry<Result>>;
}

const REFUSAL_FOR_NEED: Readonly<Record<AccessNeed, PlaylistRefusal>> = {
  [AccessNeed.Read]: Refusal.PlaylistNotFoundRead,
  [AccessNeed.Write]: Refusal.PlaylistNotFoundWrite,
  [AccessNeed.Owner]: Refusal.PlaylistNotFoundManage
};

export function playlistGrant(
  database: DatabaseHandle,
  playlistId: string,
  accountId: string,
  need: AccessNeed
): Entry<PlaylistGrant, PlaylistRefusal> {
  const access = resolvePlaylistAccess(database, playlistId, accountId);
  const refusal = REFUSAL_FOR_NEED[need];

  if (access === null || !satisfies(access, need)) {
    return { outcome: EntryOutcome.Denied, refusal };
  }

  return {
    outcome: EntryOutcome.Granted,
    grant: { [grantBrand]: true, accountId, playlistId, access, refusal }
  };
}

/* A track has no level of its own, so a write is the only need it asks for. */
export function trackGrant(
  database: DatabaseHandle,
  trackId: string,
  accountId: string
): Entry<TrackGrant> {
  const refusal = Refusal.TrackNotFound;

  if (!canAccountWriteTrack(database, trackId, accountId)) {
    return { outcome: EntryOutcome.Denied, refusal };
  }

  return {
    outcome: EntryOutcome.Granted,
    grant: { [grantBrand]: true, accountId, trackId, refusal }
  };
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

/* The access check runs before the role read. The handler receives the grant,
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
      const entry = playlistGrant(database, playlistId, accountId, need);

      if (entry.outcome === EntryOutcome.Denied) {
        return {
          outcome: RoleEntryOutcome.Denied,
          refusal: entry.refusal
        };
      }

      return withRole(roleSource, request, action, () => handler(entry.grant));
    },
    trackRoleEntry: async (request, trackId, accountId, action, handler) => {
      const entry = trackGrant(database, trackId, accountId);

      if (entry.outcome === EntryOutcome.Denied) {
        return {
          outcome: RoleEntryOutcome.Denied,
          refusal: entry.refusal
        };
      }

      return withRole(roleSource, request, action, () => handler(entry.grant));
    }
  };
}
