import { type ClientReport, ClientReportSchema } from '@playliberty/contracts';

import {
  MAX_PENDING_BYTES,
  MAX_PENDING_REPORTS,
  MAX_REPORT_BYTES
} from '../reportLimits';
import type { IReportFileStore, StoredReportFile } from '../types';
import { utf8ByteLength } from '../utf8ByteLength';

/* One file per report, oldest first. The store owns the bound: a crash loop
 * cannot fill the phone, and an invalid leftover file is removed, not retried. */
export class PendingReportStore {
  constructor(private readonly _files: IReportFileStore) {}

  async save(report: ClientReport): Promise<void> {
    const contents = JSON.stringify(report);

    if (utf8ByteLength(contents) > MAX_REPORT_BYTES) {
      return;
    }

    await this._files.write(reportFileName(report.id), contents);
    await this._enforceBounds();
  }

  async read(id: string): Promise<ClientReport | null> {
    const contents = await this._files.read(reportFileName(id));

    return contents === null ? null : parseReport(contents);
  }

  async remove(id: string): Promise<void> {
    await this._files.remove(reportFileName(id));
  }

  async pending(): Promise<ClientReport[]> {
    const reports: ClientReport[] = [];

    for (const file of await this._oldestFirst()) {
      const contents = await this._files.read(file.name);

      if (contents === null) {
        continue;
      }

      const report = parseReport(contents);

      if (report === null) {
        await this._files.remove(file.name);
        continue;
      }

      reports.push(report);
    }

    return reports;
  }

  private async _enforceBounds(): Promise<void> {
    const files = await this._files.list();
    let count = files.length;
    let bytes = files.reduce((sum, file) => sum + file.size, 0);

    for (const file of oldestFirst(files)) {
      if (count <= MAX_PENDING_REPORTS && bytes <= MAX_PENDING_BYTES) {
        break;
      }

      await this._files.remove(file.name);
      count -= 1;
      bytes -= file.size;
    }
  }

  private async _oldestFirst(): Promise<readonly StoredReportFile[]> {
    return oldestFirst(await this._files.list());
  }
}

function oldestFirst(
  files: readonly StoredReportFile[]
): readonly StoredReportFile[] {
  return [...files].sort(
    (left, right) =>
      left.lastModified - right.lastModified ||
      left.name.localeCompare(right.name)
  );
}

function reportFileName(id: string): string {
  return `${id}.json`;
}

function parseReport(contents: string): ClientReport | null {
  let body: unknown;

  try {
    body = JSON.parse(contents);
  } catch {
    return null;
  }

  const parsed = ClientReportSchema.safeParse(body);

  return parsed.success ? parsed.data : null;
}
