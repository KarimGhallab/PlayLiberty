import * as SecureStore from 'expo-secure-store';

import type { LanguageStore } from '@playliberty/i18n';

/* Not a secret: it shares the secure store with the token, one storage owner.
 * The binding writes synchronously, so the write is fired and forgotten. */

export const secureLanguageStore: LanguageStore = {
  getItem: key => SecureStore.getItem(key),
  setItem: (key, value) => {
    SecureStore.setItem(key, value);
  }
};
