import { Directory, File, Paths } from 'expo-file-system';

import type { IReportFileStore, StoredReportFile } from './types';

/* The store owns parsing; this seam only reads and writes files. */
export class ExpoReportFileStore implements IReportFileStore {
  private readonly _directory = new Directory(
    Paths.document,
    'diagnostics',
    'pending'
  );

  async list(): Promise<readonly StoredReportFile[]> {
    this._ensureDirectory();

    return this._directory.list().flatMap(entry => {
      if (!(entry instanceof File)) {
        return [];
      }

      return [
        {
          name: entry.name,
          size: entry.size,
          lastModified: entry.lastModified ?? 0
        }
      ];
    });
  }

  async read(name: string): Promise<string | null> {
    this._ensureDirectory();

    const file = new File(this._directory, name);

    return file.exists ? file.text() : null;
  }

  async write(name: string, contents: string): Promise<void> {
    this._ensureDirectory();

    const file = new File(this._directory, name);
    file.create({ intermediates: true, overwrite: true });
    await file.write(contents);
  }

  async remove(name: string): Promise<void> {
    this._ensureDirectory();

    const file = new File(this._directory, name);

    if (file.exists) {
      file.delete();
    }
  }

  private _ensureDirectory(): void {
    if (!this._directory.exists) {
      this._directory.create({ intermediates: true, idempotent: true });
    }
  }
}
