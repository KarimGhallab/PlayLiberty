import {
  IconCopy,
  IconDotsVertical,
  IconRotate,
  IconScissorsOff,
  IconTrash
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { memo, useRef, useState } from 'react';

import type { PlaylistTrack } from '@playliberty/contracts';
import { TrackFileStatus, UserRole, endpoints } from '@playliberty/contracts';
import { formatDuration, trackStateFacts, useI18n } from '@playliberty/i18n';
import { failureSentence } from '@playliberty/i18n';
import { lockedTrackActionsFor, trackActionsFor } from '@playliberty/library';
import { isPlayable } from '@playliberty/player';
import { fileTone, trackTone } from '@playliberty/ui-foundation';

import { mediaUrl } from '../../api/endpoints/endpoints';
import Menu from '../Menu/Menu';
import Spinner from '../Spinner/Spinner';
import TrackBars from '../TrackBars';
import { useDismissibleMenu } from '../useDismissibleMenu/useDismissibleMenu';
import styles from './TrackRow.module.scss';

/*
 * The whole row plays, the end lane opens the menu. Copy link is always in the
 * lane, only the current row draws a word, and no state rests on colour.
 */

interface TrackRowProps {
  readonly association: PlaylistTrack;
  readonly current: boolean;
  /** Whether the queue is actually playing, which decides play against pause. */
  readonly playing: boolean;
  readonly onPlay: (trackId: string) => void;
  /** Retry a failed download. Absent when the caller cannot act on the track. */
  readonly onRetry?: (trackId: string) => void;
  /**
   * Re-fetch a failed fileless track whole, without trimming. Absent when the
   * caller cannot act on the track.
   */
  readonly onFetchWhole?: (trackId: string) => void;
  /** Remove the track from the playlist. Absent when the caller cannot curate. */
  readonly onRemove?: (trackId: string) => void;
  /** Copy this row's link. Always available, even without curate rights. */
  readonly onCopyLink: (trackId: string) => void;
  /** Whether a row action is in flight; it gates the mutating items, not Copy link. */
  readonly busy?: boolean;
  /** Whether the playlist skips non-music parts, which decides Fetch whole. */
  readonly skipNonMusic?: boolean;
  /** Whether this row's press is waiting on its queue read. */
  readonly starting?: boolean;
  readonly pending?: boolean;
  /* The reader's role; a demo keeps the member lane with writes locked. */
  readonly role?: UserRole;
}

interface LaneItem {
  readonly label: string;
  readonly icon: ReactNode;
  readonly destructive?: boolean;
  readonly disabled?: boolean;
  readonly run: () => void;
}

function TrackRow({
  association,
  current,
  playing,
  onPlay,
  onRetry,
  onFetchWhole,
  onRemove,
  onCopyLink,
  busy = false,
  skipNonMusic = false,
  starting = false,
  pending = false,
  role = UserRole.Member
}: TrackRowProps) {
  const { t } = useI18n();
  const { track } = association;
  const facts = trackStateFacts(
    t,
    track.fileStatus,
    track.sourceStatus,
    track.provider
  );
  const stateTone = fileTone(track.fileStatus, track.sourceStatus);
  const sourceTone = trackTone(track.fileStatus, track.sourceStatus);
  const playable = isPlayable(track);
  const downloading = track.fileStatus === TrackFileStatus.Downloading;
  /* A recorded thumbnail can outlive its file; a failed read falls to the hatch,
   * and the failed path scopes it so a new thumbnail gets its own attempt. */
  const [failedThumbnailPath, setFailedThumbnailPath] = useState<string | null>(
    null
  );
  const artwork =
    track.thumbnailPath === null || failedThumbnailPath === track.thumbnailPath
      ? null
      : mediaUrl(endpoints.trackThumbnail, { trackId: track.id });
  const label =
    current && playing
      ? t('trackRow.pause', { title: track.title })
      : t('trackRow.play', { title: track.title });
  const [menuOpen, setMenuOpen] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const menuAnchorRef = useRef<HTMLSpanElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useDismissibleMenu({
    open: menuOpen,
    containerRef: menuAnchorRef,
    triggerRef: menuButtonRef,
    onOpen: () => setMenuOpen(true),
    onClose: () => setMenuOpen(false)
  });

  /* A locked row drops the mutating items, never the menu: the shared list owns
   * the set, this lane owns the glyphs and handlers. */
  const locked = downloading || busy || pending || starting;
  const memberCanWrite = onRemove !== undefined;
  const roleLocked = lockedTrackActionsFor(
    track,
    memberCanWrite,
    skipNonMusic,
    false,
    role
  );
  const laneActions = [
    ...trackActionsFor(track, memberCanWrite, skipNonMusic, locked, role).map(
      action => ({ action, disabled: false })
    ),
    ...roleLocked.map(action => ({ action, disabled: true }))
  ];
  const laneItems: LaneItem[] = laneActions
    .filter(
      entry =>
        entry.action.key === 'copy' ||
        (entry.action.key === 'retry' && onRetry !== undefined) ||
        (entry.action.key === 'fetchWhole' && onFetchWhole !== undefined) ||
        (entry.action.key === 'remove' && onRemove !== undefined)
    )
    .map(({ action, disabled }) => {
      const className = styles.trackRow__menuIcon;
      const icon =
        action.key === 'copy' ? (
          <IconCopy
            className={className}
            aria-hidden="true"
            focusable="false"
          />
        ) : action.key === 'retry' ? (
          <IconRotate
            className={className}
            aria-hidden="true"
            focusable="false"
          />
        ) : action.key === 'fetchWhole' ? (
          <IconScissorsOff
            className={className}
            aria-hidden="true"
            focusable="false"
          />
        ) : (
          <IconTrash
            className={className}
            aria-hidden="true"
            focusable="false"
          />
        );
      const run = disabled
        ? () => undefined
        : action.key === 'copy'
          ? () => onCopyLink(track.id)
          : action.key === 'retry'
            ? () => onRetry?.(track.id)
            : action.key === 'fetchWhole'
              ? () => onFetchWhole?.(track.id)
              : () => onRemove?.(track.id);

      return {
        label: t(action.label),
        icon,
        destructive: action.key === 'remove',
        disabled,
        run
      };
    });

  const lane = (
    <span className={styles.trackRow__menuAnchor} ref={menuAnchorRef}>
      <button
        ref={menuButtonRef}
        type="button"
        className={styles.trackRow__action}
        aria-label={t('trackRow.actions', { title: track.title })}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(open => !open)}>
        <IconDotsVertical
          className={styles.trackRow__actionIcon}
          aria-hidden="true"
          focusable="false"
        />
      </button>
      <Menu
        open={menuOpen}
        items={laneItems.map(item => ({
          key: item.label,
          label: item.label,
          icon: item.icon,
          destructive: item.destructive === true,
          disabled: item.disabled === true,
          onSelect: item.run
        }))}
        triggerRef={menuButtonRef}
        onClose={() => setMenuOpen(false)}
        className={styles.trackRow__menu}
        itemClassName={styles.trackRow__menuItem}
        note={roleLocked.length === 0 ? undefined : t('demo.trackReason')}
      />
    </span>
  );

  return (
    <li
      className={styles.trackRow}
      data-state={current ? (playing ? 'playing' : 'paused') : undefined}
      data-playable={playable ? 'true' : undefined}
      data-downloading={downloading ? 'true' : undefined}
      data-pending={pending ? 'true' : undefined}
      data-starting={starting ? 'true' : undefined}
      aria-busy={pending || starting ? true : undefined}>
      <span
        className={styles.trackRow__art}
        data-art={artwork === null ? 'no-art' : 'art'}>
        {artwork === null ? null : (
          <img
            className={styles.trackRow__image}
            src={artwork}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setFailedThumbnailPath(track.thumbnailPath)}
          />
        )}
        {starting ? (
          <>
            <span className={styles.trackRow__scrim} aria-hidden="true" />
            <Spinner className={styles.trackRow__spinner} />
          </>
        ) : null}
        {current ? (
          <span className={styles.trackRow__scrim} aria-hidden="true" />
        ) : null}
        {current ? (
          <TrackBars
            className={styles.trackRow__bars}
            barClassName={styles.trackRow__bar}
          />
        ) : null}
      </span>
      <div className={styles.trackRow__body}>
        <span className={styles.trackRow__title}>{track.title}</span>
        <span className={styles.trackRow__sub}>
          {current ? (
            <span className={styles.trackRow__now}>
              {playing ? t('trackBars.playing') : t('trackBars.paused')}
            </span>
          ) : null}
          {facts.file === null ? null : (
            <span className={styles.trackRow__state} data-tone={stateTone}>
              {facts.file}
            </span>
          )}
          {facts.source === null ? null : (
            <>
              {facts.file === null ? null : (
                <span className={styles.trackRow__separator} aria-hidden="true">
                  ·
                </span>
              )}
              <span className={styles.trackRow__source} data-tone={sourceTone}>
                {facts.source}
              </span>
            </>
          )}
          {/* The recorded policy, drawn only when it is the non-default one: a
           * track fetched whole must read as deliberate. */}
          {track.skipNonMusic ? null : (
            <span className={styles.trackRow__policy}>
              {t('trackRow.fullLength')}
            </span>
          )}
          {/* The stored kind leads; the vendor's diagnostic waits behind the
           * disclosure, reachable by touch and keyboard. */}
          {track.failureKind === null && track.failureReason === null ? null : (
            <>
              <span className={styles.trackRow__sentence}>
                {failureSentence(t, track.failureKind)}
              </span>
              {track.failureReason === null ? null : (
                <button
                  type="button"
                  className={styles.trackRow__reveal}
                  aria-label={
                    revealed
                      ? t('trackRow.hideDetailsFor', { title: track.title })
                      : t('trackRow.showDetailsFor', { title: track.title })
                  }
                  aria-expanded={revealed}
                  onClick={() => setRevealed(current => !current)}>
                  {revealed
                    ? t('trackRow.hideDetails')
                    : t('trackRow.showDetails')}
                </button>
              )}
            </>
          )}
        </span>
        {revealed && track.failureReason !== null ? (
          <pre className={styles.trackRow__raw}>{track.failureReason}</pre>
        ) : null}
      </div>
      <span
        className={styles.trackRow__duration}
        data-none={track.durationSeconds === null ? 'true' : undefined}>
        {track.durationSeconds === null
          ? '--:--'
          : formatDuration(track.durationSeconds)}
      </span>
      {playable ? (
        <button
          type="button"
          className={styles.trackRow__hit}
          aria-label={label}
          aria-busy={starting ? true : undefined}
          disabled={pending || starting}
          onClick={() => onPlay(track.id)}
        />
      ) : null}
      <span className={styles.trackRow__laneSlot}>{lane}</span>
    </li>
  );
}

/*
 * Memoized so a parent render skips a row whose props did not change; the
 * detail page keeps its callbacks stable, which makes that meaningful.
 */
export default memo(TrackRow);
