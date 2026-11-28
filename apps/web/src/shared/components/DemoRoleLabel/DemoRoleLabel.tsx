import { UserRole } from '@playliberty/contracts';
import { useI18n } from '@playliberty/i18n';

import styles from './DemoRoleLabel.module.scss';

interface DemoRoleLabelProps {
  readonly role: UserRole | undefined;
}

/* The web header has no account door: a demo keeps one plain role label. */
export default function DemoRoleLabel({ role }: DemoRoleLabelProps) {
  const { t } = useI18n();

  if (role !== UserRole.Demo) {
    return null;
  }

  return (
    <span className={styles.demoRole}>
      <span className={styles.demoRule} aria-hidden="true" />
      {t('account.demo')}
    </span>
  );
}
