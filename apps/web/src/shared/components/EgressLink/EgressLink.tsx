import { IconArrowsExchange } from '@tabler/icons-react';
import { Link } from '@tanstack/react-router';

import { useI18n } from '@playliberty/i18n';

import styles from './EgressLink.module.scss';

/*
 * The operator's door to the exit pool, in the library header: admin-only at
 * the call site, gated by the server. The icon carries the egress role colour.
 */
export default function EgressLink() {
  const { t } = useI18n();

  return (
    <Link
      to="/egress"
      className={styles.egressLink}
      aria-label={t('egress.title')}
      title={t('egress.title')}>
      <IconArrowsExchange size={18} aria-hidden="true" />
    </Link>
  );
}
