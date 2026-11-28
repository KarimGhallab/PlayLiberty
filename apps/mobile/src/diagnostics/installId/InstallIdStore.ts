import type { IInstallIdStorage } from '../types';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/* One id per install, created once and kept in secure storage. A stored value
 * that is not a UUID is replaced rather than trusted. */
export class InstallIdStore {
  constructor(
    private readonly _storage: IInstallIdStorage,
    private readonly _createId: () => string
  ) {}

  async get(): Promise<string> {
    const stored = await this._storage.read();

    if (stored !== null && UUID.test(stored)) {
      return stored;
    }

    const created = this._createId();
    await this._storage.write(created);

    return created;
  }
}
