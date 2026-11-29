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
