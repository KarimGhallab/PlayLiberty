import { IconUser } from '@tabler/icons-react';

import type { Account } from '@playliberty/contracts';
import { sleeveIndex } from '@playliberty/ui-foundation';

import styles from './AccountMenu.module.scss';

export interface AccountFaceProps {
  readonly account: Account | null;
  readonly size: number;
}

/* The mobile account avatar in CSS: the edge's picture, or the initial on the
 * sleeve its id derives. */
export default function AccountFace({ account, size }: AccountFaceProps) {
  const box = { width: size, height: size };

  if (account === null) {
    return (
      <span className={styles.accountFace} style={box}>
        <IconUser size={Math.round(size * 0.5)} aria-hidden="true" />
      </span>
    );
  }

  if (account.avatarUrl !== null) {
    return (
      <img
        className={styles.accountFace__image}
        style={box}
        src={account.avatarUrl}
        alt=""
      />
    );
  }

  const initial = account.displayName.trim().charAt(0).toUpperCase() || '?';

  return (
    <span
      className={styles.accountFace__monogram}
      style={{ ...box, fontSize: Math.round(size * 0.42) }}
      data-sleeve={sleeveIndex(account.id)}>
      {initial}
    </span>
  );
}
