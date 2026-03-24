import type { CaseRecord, StorageDriver, StorageHealth } from '../types.js';

export interface AktenStore {
  readonly driver: StorageDriver;
  initialize(): Promise<void>;
  listRecords(): Promise<CaseRecord[]>;
  getRecord(recordId: string): Promise<CaseRecord | undefined>;
  insert(recordInput: Omit<CaseRecord, 'id'>): Promise<CaseRecord>;
  getHealth(): Promise<StorageHealth>;
}
