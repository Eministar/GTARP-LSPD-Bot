import type { DatabaseState, StorageConfig } from '../types.js';
import { JsonAktenStore } from './json-store.js';
import { MySqlAktenStore } from './mysql-store.js';
import type { AktenStore } from './store.js';

const createEmptyDatabaseState = (): DatabaseState => ({
  version: 1,
  lastCounter: 0,
  records: [],
});

export const createAktenStore = (storageConfig: StorageConfig): AktenStore => {
  if (storageConfig.driver === 'mysql') {
    if (!storageConfig.mysql) {
      throw new Error('MySQL ist als Speicher aktiviert, aber mysql-Konfiguration fehlt.');
    }

    return new MySqlAktenStore(storageConfig.mysql);
  }

  return new JsonAktenStore(storageConfig.jsonFile, createEmptyDatabaseState());
};
