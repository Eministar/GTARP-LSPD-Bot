import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { CaseRecord, DatabaseState, StorageHealth } from '../types.js';
import type { AktenStore } from './store.js';

const sortByNewest = (left: CaseRecord, right: CaseRecord): number =>
  right.createdAt.localeCompare(left.createdAt);

const formatRecordId = (counter: number): string => `AKT-${String(counter).padStart(4, '0')}`;

export class JsonAktenStore implements AktenStore {
  public readonly driver = 'json' as const;
  private readonly filePath: string;

  public constructor(filePath: string, private readonly defaultState: DatabaseState) {
    this.filePath = resolve(process.cwd(), filePath);
  }

  public async initialize(): Promise<void> {
    mkdirSync(dirname(this.filePath), { recursive: true });

    if (!existsSync(this.filePath)) {
      this.writeState(this.defaultState);
    }
  }

  public async listRecords(): Promise<CaseRecord[]> {
    return this.readState().records.slice().sort(sortByNewest);
  }

  public async getRecord(recordId: string): Promise<CaseRecord | undefined> {
    return this.readState().records.find((record) => record.id === recordId);
  }

  public async insert(recordInput: Omit<CaseRecord, 'id'>): Promise<CaseRecord> {
    const state = this.readState();
    const nextCounter = state.lastCounter + 1;
    const record: CaseRecord = {
      id: formatRecordId(nextCounter),
      ...recordInput,
    };

    const nextState: DatabaseState = {
      ...state,
      lastCounter: nextCounter,
      records: [record, ...state.records].sort(sortByNewest),
    };

    this.writeState(nextState);

    return record;
  }

  public async getHealth(): Promise<StorageHealth> {
    return {
      driver: this.driver,
      ok: existsSync(this.filePath),
      detail: this.filePath,
    };
  }

  private readState(): DatabaseState {
    const raw = readFileSync(this.filePath, 'utf8').trim();

    if (!raw) {
      this.writeState(this.defaultState);
      return this.defaultState;
    }

    const parsed = JSON.parse(raw) as DatabaseState;

    return {
      version: parsed.version ?? this.defaultState.version,
      lastCounter: parsed.lastCounter ?? this.defaultState.lastCounter,
      records: Array.isArray(parsed.records) ? parsed.records : this.defaultState.records,
    };
  }

  private writeState(state: DatabaseState): void {
    writeFileSync(this.filePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  }
}
