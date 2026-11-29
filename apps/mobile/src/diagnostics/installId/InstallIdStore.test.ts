import { describe, expect, it } from '@jest/globals';

import type { IInstallIdStorage } from '../types';
import { InstallIdStore } from './InstallIdStore';

class MemoryInstallIdStorage implements IInstallIdStorage {
  value: string | null = null;
  writes: string[] = [];

  async read(): Promise<string | null> {
    return this.value;
  }

  async write(value: string): Promise<void> {
    this.value = value;
    this.writes.push(value);
  }
}

describe('InstallIdStore', () => {
  it('creates one id, stores it, and keeps returning it', async () => {
    const storage = new MemoryInstallIdStorage();
    const store = new InstallIdStore(
      storage,
      () => '33333333-3333-4333-8333-333333333333'
    );

    const first = await store.get();
    const second = await store.get();

    expect(first).toBe('33333333-3333-4333-8333-333333333333');
    expect(second).toBe(first);
    expect(storage.writes).toEqual([first]);
  });

  it('replaces a stored value that is not an id', async () => {
    const storage = new MemoryInstallIdStorage();
    storage.value = 'not-an-id';
    const store = new InstallIdStore(
      storage,
      () => '44444444-4444-4444-8444-444444444444'
    );

    await expect(store.get()).resolves.toBe(
      '44444444-4444-4444-8444-444444444444'
    );
    expect(storage.writes).toEqual(['44444444-4444-4444-8444-444444444444']);
  });
});
