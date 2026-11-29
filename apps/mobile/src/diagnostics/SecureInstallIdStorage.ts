import * as SecureStore from 'expo-secure-store';

import type { IInstallIdStorage } from './types';

const INSTALL_ID_KEY = 'playliberty.install-id';

/* The install id is not a secret users must protect, but SecureStore already
 * owns the app's durable key-value storage, so it is not a second mechanism. */
export class SecureInstallIdStorage implements IInstallIdStorage {
  async read(): Promise<string | null> {
    return SecureStore.getItemAsync(INSTALL_ID_KEY);
  }

  async write(value: string): Promise<void> {
    await SecureStore.setItemAsync(INSTALL_ID_KEY, value);
  }
}
