import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';

import type { Account } from '@playliberty/contracts';
import { UserRole } from '@playliberty/contracts';
import { I18nProvider } from '@playliberty/i18n';

import AccountMenu from './AccountMenu';

const ADMIN: Account = {
  id: 'account-admin',
  displayName: 'Ada',
  email: 'ada@example.com',
  avatarUrl: null,
  role: UserRole.Admin
};

const DEMO: Account = {
  ...ADMIN,
  id: 'account-demo',
  displayName: 'Dee',
  role: UserRole.Demo
};

const MEMBER: Account = {
  ...ADMIN,
  id: 'account-member',
  displayName: 'Mia',
  role: UserRole.Member
};

function renderMenu(account: Account = ADMIN) {
  return render(
    <I18nProvider preferred={['en']}>
      <AccountMenu account={account} />
    </I18nProvider>
  );
}

function openMenu(): void {
  fireEvent.click(screen.getByRole('button', { name: 'Account' }));
}

describe('AccountMenu', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('names the account and its admin role above the languages', () => {
    renderMenu();
    openMenu();

    expect(screen.getByText('Ada')).toBeInTheDocument();
    expect(screen.getByText('Admin')).toBeInTheDocument();
    expect(
      screen.getByRole('menuitemradio', { name: 'English' })
    ).toHaveAttribute('aria-checked', 'true');
    expect(
      screen.getByRole('menuitemradio', { name: 'Français' })
    ).toHaveAttribute('aria-checked', 'false');
  });

  it('names a demo role and leaves a member unlabelled', () => {
    const demo = renderMenu(DEMO);
    openMenu();

    expect(screen.getByText('Demo')).toBeInTheDocument();

    demo.unmount();

    renderMenu(MEMBER);
    openMenu();

    expect(screen.queryByText('Member')).not.toBeInTheDocument();
    expect(screen.queryByText('Admin')).not.toBeInTheDocument();
    expect(screen.queryByText('Demo')).not.toBeInTheDocument();
  });

  it('switches the language, closes and returns focus', async () => {
    renderMenu();
    openMenu();

    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Français' }));

    expect(screen.getByRole('button', { name: 'Compte' })).toHaveFocus();
    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });
  });

  it('has no axe violations with the menu open', async () => {
    const { container } = renderMenu();
    openMenu();

    const results = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } }
    });
    expect(results.violations).toEqual([]);
  });
});
