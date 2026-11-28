import type { Track } from '@playliberty/contracts';
import {
  RoleAction,
  TrackFileStatus,
  UserRole,
  roleAllows
} from '@playliberty/contracts';
import type { MessageKey, Messages } from '@playliberty/i18n';

export type TrackActionKey = 'copy' | 'retry' | 'fetchWhole' | 'remove';

export interface TrackAction {
  readonly key: TrackActionKey;
  readonly label: MessageKey<Messages>;
}

const COPY: TrackAction = { key: 'copy', label: 'trackRow.copyLink' };

/* Copy link is universal; Retry and Fetch whole are the write collaborator's
 * failed-track repairs, Remove its curation. A demo and a busy row keep Copy
 * link only. */
export function trackActionsFor(
  track: Track,
  canWrite: boolean,
  skipNonMusic: boolean,
  busy: boolean,
  role: UserRole = UserRole.Member
): readonly TrackAction[] {
  if (!roleAllows(role, RoleAction.CurateTrack) || busy || !canWrite) {
    return [COPY];
  }

  const actions: TrackAction[] = [COPY];

  if (track.fileStatus === TrackFileStatus.Failed) {
    actions.push({ key: 'retry', label: 'trackRow.retry' });

    if (skipNonMusic) {
      actions.push({ key: 'fetchWhole', label: 'trackRow.fetchWhole' });
    }
  }

  actions.push({ key: 'remove', label: 'trackRow.remove' });

  return actions;
}

/* The member row a role loses, so a client can draw the locked rows in place.
 * A reader or a busy row already holds only Copy link, so nothing is locked. */
export function lockedTrackActionsFor(
  track: Track,
  canWrite: boolean,
  skipNonMusic: boolean,
  busy = false,
  role: UserRole = UserRole.Demo
): readonly TrackAction[] {
  const allowedKeys = new Set(
    trackActionsFor(track, canWrite, skipNonMusic, busy, role).map(
      action => action.key
    )
  );

  return trackActionsFor(
    track,
    canWrite,
    skipNonMusic,
    busy,
    UserRole.Member
  ).filter(action => action.key !== 'copy' && !allowedKeys.has(action.key));
}
