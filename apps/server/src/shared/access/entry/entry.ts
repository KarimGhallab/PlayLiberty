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

/* The route supplies the read; the entry calls it after access grants, so an
 * outage cannot replace a not-found. Null means failure, already audited. */
export type RoleReader = () => Promise<UserRole | null>;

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

/* A role-only decision has no target to reach, so it reads the role first. */
export async function roleEntry<Result>(
  action: RoleAction,
  readRole: RoleReader,
  handler: () => Result | Promise<Result>
): Promise<RoleEntry<Result>> {
  const role = await readRole();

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
export async function playlistRoleEntry<Result>(
  database: DatabaseHandle,
  playlistId: string,
  accountId: string,
  need: AccessNeed,
  action: RoleAction,
  readRole: RoleReader,
  handler: (access: PlaylistAccess) => Result | Promise<Result>
): Promise<RoleEntry<Result>> {
  const access = resolvePlaylistAccess(database, playlistId, accountId);

  if (access === null || !satisfies(access, need)) {
    return { outcome: RoleEntryOutcome.Denied };
  }

  const role = await readRole();

  if (role === null) {
    return { outcome: RoleEntryOutcome.Unavailable };
  }

  if (!roleAllows(role, action)) {
    return { outcome: RoleEntryOutcome.Forbidden, role };
  }

  return {
    outcome: RoleEntryOutcome.Granted,
    value: await handler(access),
    role
  };
}

export async function trackRoleEntry<Result>(
  database: DatabaseHandle,
  trackId: string,
  accountId: string,
  action: RoleAction,
  readRole: RoleReader,
  handler: () => Result | Promise<Result>
): Promise<RoleEntry<Result>> {
  if (!canAccountWriteTrack(database, trackId, accountId)) {
    return { outcome: RoleEntryOutcome.Denied };
  }

  const role = await readRole();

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
