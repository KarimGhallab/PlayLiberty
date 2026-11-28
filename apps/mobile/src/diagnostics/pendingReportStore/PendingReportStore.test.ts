import { describe, expect, it } from '@jest/globals';

import { type ClientReport, ClientReportKind } from '@playliberty/contracts';

import type { IReportFileStore, StoredReportFile } from '../types';
import { utf8ByteLength } from '../utf8ByteLength';
import { PendingReportStore } from './PendingReportStore';

class MemoryReportFileStore implements IReportFileStore {
  readonly files = new Map<
    string,
    { contents: string; size: number; lastModified: number }
  >();
  private _clock = 1;

  async list(): Promise<readonly StoredReportFile[]> {
    return [...this.files.entries()].map(([name, file]) => ({
      name,
      size: file.size,
      lastModified: file.lastModified
    }));
  }

  async read(name: string): Promise<string | null> {
    return this.files.get(name)?.contents ?? null;
  }

  async write(name: string, contents: string): Promise<void> {
    this.files.set(name, {
      contents,
      size: utf8ByteLength(contents),
      lastModified: this._clock
    });
    this._clock += 1;
  }

  async remove(name: string): Promise<void> {
    this.files.delete(name);
  }
}

let sequence = 0;

function report(overrides: Partial<ClientReport> = {}): ClientReport {
  sequence += 1;

  return {
    id: `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
    installId: '22222222-2222-4222-8222-222222222222',
    kind: ClientReportKind.Crash,
    appVersion: '1.2.3',
    versionCode: 1_002_003,
    platform: 'android',
    osVersion: '14',
    deviceModel: 'Pixel 8',
    deviceBrand: 'Google',
    abi: null,
    route: '/',
    fingerprint: `fingerprint-${sequence}`,
    stack: 'Error: boom',
    nativeExit: null,
    breadcrumbs: [],
    requestIds: [],
    player: null,
    capturedAt: '2026-11-27T10:00:00.000Z',
    ...overrides
  };
}

describe('PendingReportStore', () => {
  it('stops at 100 pending reports and drops the oldest', async () => {
    const files = new MemoryReportFileStore();
    const store = new PendingReportStore(files);
    const reports: ClientReport[] = [];

    for (let index = 0; index < 101; index += 1) {
      const next = report();
      reports.push(next);
      await store.save(next);
    }

    const pending = await store.pending();
    expect(pending).toHaveLength(100);
    expect(pending.some(item => item.id === reports[0]?.id)).toBe(false);
    expect(pending.some(item => item.id === reports[100]?.id)).toBe(true);
  });

  it('stops at 10 MB and drops the oldest reports', async () => {
    const files = new MemoryReportFileStore();
    const store = new PendingReportStore(files);

    for (let index = 0; index < 43; index += 1) {
      await store.save(report({ stack: 'x'.repeat(250_000) }));
    }

    const stored = await files.list();
    const total = stored.reduce((sum, file) => sum + file.size, 0);
    expect(total).toBeLessThanOrEqual(10 * 1024 * 1024);
    expect(stored.length).toBeLessThan(43);
  });

  it('reads and removes a stored report by id', async () => {
    const files = new MemoryReportFileStore();
    const store = new PendingReportStore(files);
    const stored = report();

    await store.save(stored);

    await expect(store.read(stored.id)).resolves.toEqual(stored);
    await store.remove(stored.id);
    await expect(store.read(stored.id)).resolves.toBeNull();
    await expect(store.pending()).resolves.toEqual([]);
  });
});
