import type { ClientReport } from '@playliberty/contracts';

/* The device facts a report names, without anything that identifies a user. */
export interface ReportDeviceFacts {
  readonly appVersion: string;
  readonly versionCode: number;
  readonly platform: string;
  readonly osVersion: string;
  readonly deviceModel: string;
  readonly deviceBrand: string;
  readonly abi: string | null;
}

export interface StoredReportFile {
  readonly name: string;
  readonly size: number;
  readonly lastModified: number;
}

export interface IReportFileStore {
  list(): Promise<readonly StoredReportFile[]>;
  read(name: string): Promise<string | null>;
  write(name: string, contents: string): Promise<void>;
  remove(name: string): Promise<void>;
}

export interface IInstallIdStorage {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
}

export interface IClientReportStore {
  save(report: ClientReport): Promise<void>;
}
