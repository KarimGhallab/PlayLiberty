import { ShareLevel } from '@playliberty/contracts';
import type { PlaylistAccess } from '@playliberty/contracts';

/*
 * The one access rule: a resolved level satisfies a need when it is in that
 * need's list. Every share filter reads here, so a level joins in one place.
 */

export enum AccessNeed {
  Read = 'read',
  Write = 'write',
  Owner = 'owner'
}

const GRANTED: Readonly<Record<AccessNeed, readonly PlaylistAccess[]>> = {
  [AccessNeed.Read]: ['owner', ShareLevel.Read, ShareLevel.Write],
  [AccessNeed.Write]: ['owner', ShareLevel.Write],
  [AccessNeed.Owner]: ['owner']
};

export function satisfies(access: PlaylistAccess, need: AccessNeed): boolean {
  return GRANTED[need].includes(access);
}

export function shareLevelsFor(need: AccessNeed): readonly ShareLevel[] {
  return GRANTED[need].filter(
    (level): level is ShareLevel => level !== 'owner'
  );
}

export function ownerGrants(need: AccessNeed): boolean {
  return GRANTED[need].includes('owner');
}
