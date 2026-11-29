import type { Account } from '@playliberty/contracts';
import { UserRole } from '@playliberty/contracts';
import { Language } from '@playliberty/i18n';
import type { MessageKey, Messages, Translator } from '@playliberty/i18n';

export interface AccountMenuProps {
  readonly account: Account | null;
}

export const LANGUAGES: readonly {
  readonly value: Language;
  readonly label: MessageKey<Messages>;
}[] = [
  { value: Language.English, label: 'language.english' },
  { value: Language.French, label: 'language.french' }
];

/* The mobile sheet's rule, so the menu does not add a third word for a
 * member. */
export function roleLabelOf(
  role: UserRole | undefined,
  t: Translator<Messages>
): string | null {
  if (role === UserRole.Admin) {
    return t('account.admin');
  }

  if (role === UserRole.Demo) {
    return t('account.demo');
  }

  return null;
}

/* Pangolin's logout is a POST with a CSRF header. A blocked request lands on
 * the dashboard, where the session can be ended; a success reloads the app. */
const PANGOLIN_LOGOUT_URL = import.meta.env.VITE_PANGOLIN_LOGOUT_URL ?? '';

function dashboardFrom(logoutUrl: string): string {
  try {
    return new URL(logoutUrl).origin;
  } catch {
    return '/';
  }
}

export function signOutAtPangolin(): void {
  void (async (): Promise<void> => {
    try {
      const response = await fetch(PANGOLIN_LOGOUT_URL, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': 'x-csrf-protection' }
      });

      if (!response.ok) {
        throw new Error(`Pangolin logout answered ${response.status}.`);
      }

      window.location.assign('/');
    } catch {
      window.location.assign(dashboardFrom(PANGOLIN_LOGOUT_URL));
    }
  })();
}
