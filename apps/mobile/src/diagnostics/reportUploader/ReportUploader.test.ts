import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { waitFor } from '@testing-library/react-native';

import { type ClientReport, ClientReportKind } from '@playliberty/contracts';

import { PendingReportStore } from '../pendingReportStore/PendingReportStore';
import type { IReportFileStore, StoredReportFile } from '../types';
import { utf8ByteLength } from '../utf8ByteLength';
import { ReportUploader } from './ReportUploader';
import type { SendClientReport } from './ReportUploader';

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
    kind: ClientReportKind.Error,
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

interface Harness {
  uploader: ReportUploader;
  store: PendingReportStore;
  send: jest.MockedFunction<SendClientReport>;
  hasSession: jest.Mock<() => Promise<boolean>>;
  sleep: jest.Mock<(ms: number) => Promise<void>>;
}

function harness(
  options: {
    hasSession?: boolean;
    retryDelaysMs?: readonly number[];
  } = {}
): Harness {
  const store = new PendingReportStore(new MemoryReportFileStore());
  const send = jest.fn<SendClientReport>();
  const hasSession = jest.fn(async () => options.hasSession ?? true);
  const sleep = jest.fn(async () => undefined);
  const uploader = new ReportUploader({
    store,
    send,
    hasSession,
    sleep,
    retryDelaysMs: options.retryDelaysMs ?? [0]
  });

  return { uploader, store, send, hasSession, sleep };
}

beforeEach(() => {
  sequence = 0;
});

describe('ReportUploader', () => {
  it('does nothing before a valid session', async () => {
    const { uploader, store, send } = harness({ hasSession: false });
    const stored = report();
    await store.save(stored);

    await uploader.drain();

    expect(send).not.toHaveBeenCalled();
    await expect(store.pending()).resolves.toEqual([stored]);
  });

  it('deletes a report after a 2xx response', async () => {
    const { uploader, store, send } = harness();
    const stored = report();
    await store.save(stored);
    send.mockResolvedValue(202);

    await uploader.drain();

    expect(send).toHaveBeenCalledWith(stored);
    await expect(store.pending()).resolves.toEqual([]);
  });

  it('retries a network failure and deletes the report when the retry succeeds', async () => {
    const { uploader, store, send, sleep } = harness({
      retryDelaysMs: [250]
    });
    const stored = report();
    await store.save(stored);
    send.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(202);

    await uploader.drain();

    expect(send).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(250);
    await expect(store.pending()).resolves.toEqual([]);
  });

  it('keeps a report after a persistent 5xx response', async () => {
    const { uploader, store, send } = harness({
      retryDelaysMs: [100, 200]
    });
    const stored = report();
    await store.save(stored);
    send.mockResolvedValue(503);

    await uploader.drain();

    expect(send).toHaveBeenCalledTimes(3);
    await expect(store.pending()).resolves.toEqual([stored]);
  });

  it.each([401, 403])(
    'keeps the report and stops on a %s response',
    async status => {
      const { uploader, store, send } = harness();
      const first = report();
      const second = report();
      await store.save(first);
      await store.save(second);
      send.mockResolvedValue(status);

      await uploader.drain();

      expect(send).toHaveBeenCalledTimes(1);
      await expect(store.pending()).resolves.toEqual([first, second]);
    }
  );

  it.each([400, 413])(
    'drops a report after a %s response and continues with the next one',
    async status => {
      const { uploader, store, send } = harness();
      const first = report();
      const second = report();
      await store.save(first);
      await store.save(second);
      send.mockResolvedValueOnce(status).mockResolvedValueOnce(202);

      await uploader.drain();

      expect(send).toHaveBeenCalledTimes(2);
      await expect(store.pending()).resolves.toEqual([]);
    }
  );

  it('sends a report saved during a drain before it completes', async () => {
    const { uploader, store, send } = harness();
    const first = report();
    const second = report();
    const gate = Promise.withResolvers<void>();

    await store.save(first);
    send.mockResolvedValue(202);
    send.mockImplementationOnce(async () => {
      await gate.promise;
      return 202;
    });

    const drain = uploader.drain();

    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    await store.save(second);
    gate.resolve();
    await drain;

    expect(send).toHaveBeenCalledTimes(2);
    await expect(store.pending()).resolves.toEqual([]);
  });

  it('runs one drain at a time', async () => {
    const { uploader, store, send } = harness();
    const stored = report();
    await store.save(stored);
    const gate = Promise.withResolvers<void>();
    send.mockImplementation(async () => {
      await gate.promise;
      return 202;
    });

    const first = uploader.drain();
    const second = uploader.drain();

    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    gate.resolve();
    await Promise.all([first, second]);
    await expect(store.pending()).resolves.toEqual([]);
  });
});
