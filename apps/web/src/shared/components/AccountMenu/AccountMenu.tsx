import { IconCheck, IconLogout } from '@tabler/icons-react';

import { useI18n } from '@playliberty/i18n';

import AccountFace from './AccountFace';
import styles from './AccountMenu.module.scss';
import type { AccountMenuProps } from './accountMenuModel';
import { LANGUAGES, roleLabelOf, signOutAtPangolin } from './accountMenuModel';
import { useAccountMenu } from './useAccountMenu';
import { useAnchoredPanelStyle } from './useAnchoredPanelStyle';

/* The account menu: identity and role, language, Sign out. The avatar
 * triggers it, as on the phone. */
export default function AccountMenu({ account }: AccountMenuProps) {
  const { t, language, setLanguage } = useI18n();
  const { open, toggle, select, rootRef, triggerRef, panelRef } =
    useAccountMenu();
  const panelStyle = useAnchoredPanelStyle(open, triggerRef, panelRef);
  const role = roleLabelOf(account?.role, t);

  return (
    <div className={styles.accountMenu} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.accountMenu__trigger}
        aria-label={t('account.title')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}>
        <AccountFace account={account} size={32} />
      </button>
      {open ? (
        <div
          ref={panelRef}
          className={styles.accountMenu__panel}
          style={panelStyle}
          role="menu"
          aria-label={t('account.title')}>
          <div className={styles.accountMenu__identity} role="presentation">
            <AccountFace account={account} size={40} />
            <span className={styles.accountMenu__who}>
              <span className={styles.accountMenu__name}>
                {account?.displayName ?? t('account.loading')}
              </span>
              {role === null ? null : (
                <span
                  className={styles.accountMenu__role}
                  data-role={account?.role}>
                  {role}
                </span>
              )}
            </span>
          </div>
          <hr className={styles.accountMenu__rule} />
          {LANGUAGES.map(option => (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              tabIndex={-1}
              aria-checked={language === option.value}
              className={styles.accountMenu__item}
              onClick={() => select(() => setLanguage(option.value))}>
              <IconCheck
                size={14}
                className={styles.accountMenu__check}
                data-visible={language === option.value}
                aria-hidden="true"
              />
              {t(option.label)}
            </button>
          ))}
          <hr className={styles.accountMenu__rule} />
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            className={styles.accountMenu__item}
            data-destructive="true"
            onClick={() => select(signOutAtPangolin)}>
            <IconLogout size={14} aria-hidden="true" />
            {t('account.signOut')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
