import { randomUUID } from 'node:crypto';
import mysql, { type Pool, type PoolOptions, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import type { CaseRecord, MySqlStorageConfig, StorageHealth } from '../types.js';
import type { AktenStore } from './store.js';

const formatRecordId = (counter: number): string => `AKT-${String(counter).padStart(4, '0')}`;

type AktenRow = RowDataPacket & {
  sequence_id: number;
  record_id: string;
  case_type_id: string;
  panel_id: string | null;
  subject: string;
  created_at: string;
  created_by_id: string;
  created_by_tag: string;
  created_by_name: string;
  values_json: string;
  search_text: string;
};

export class MySqlAktenStore implements AktenStore {
  public readonly driver = 'mysql' as const;
  private pool?: Pool;

  public constructor(private readonly config: MySqlStorageConfig) {}

  public async initialize(): Promise<void> {
    await this.ensureDatabase();
    this.pool = mysql.createPool({
      host: this.config.host,
      port: this.config.port,
      user: this.config.user,
      password: this.config.password,
      database: this.config.database,
      connectionLimit: this.config.connectionLimit,
      charset: 'utf8mb4',
    } satisfies PoolOptions);

    await this.pool.execute(`
      CREATE TABLE IF NOT EXISTS akten_records (
        sequence_id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        record_id VARCHAR(32) NOT NULL UNIQUE,
        case_type_id VARCHAR(64) NOT NULL,
        panel_id VARCHAR(64) NULL,
        subject VARCHAR(255) NOT NULL,
        created_at VARCHAR(64) NOT NULL,
        created_by_id VARCHAR(64) NOT NULL,
        created_by_tag VARCHAR(128) NOT NULL,
        created_by_name VARCHAR(255) NOT NULL,
        values_json LONGTEXT NOT NULL,
        search_text LONGTEXT NOT NULL,
        INDEX idx_subject (subject),
        INDEX idx_case_type (case_type_id),
        INDEX idx_created_at (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

  }

  public async listRecords(): Promise<CaseRecord[]> {
    const pool = this.requirePool();
    const [rows] = await pool.query<AktenRow[]>('SELECT * FROM akten_records ORDER BY sequence_id DESC');

    return rows.map((row) => this.mapRow(row));
  }

  public async getRecord(recordId: string): Promise<CaseRecord | undefined> {
    const pool = this.requirePool();
    const [rows] = await pool.execute<AktenRow[]>('SELECT * FROM akten_records WHERE record_id = ? LIMIT 1', [recordId]);

    return rows[0] ? this.mapRow(rows[0]) : undefined;
  }

  public async insert(recordInput: Omit<CaseRecord, 'id'>): Promise<CaseRecord> {
    const pool = this.requirePool();
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const temporaryRecordId = `PENDING-${randomUUID()}`;
      const [insertResult] = await connection.execute<ResultSetHeader>(
        `
          INSERT INTO akten_records (
            record_id,
            case_type_id,
            panel_id,
            subject,
            created_at,
            created_by_id,
            created_by_tag,
            created_by_name,
            values_json,
            search_text
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          temporaryRecordId,
          recordInput.caseTypeId,
          recordInput.panelId ?? null,
          recordInput.subject,
          recordInput.createdAt,
          recordInput.createdBy.id,
          recordInput.createdBy.tag,
          recordInput.createdBy.displayName,
          JSON.stringify(recordInput.values),
          recordInput.searchText,
        ],
      );

      const sequenceId = Number(insertResult.insertId);
      const recordId = formatRecordId(sequenceId);

      await connection.execute('UPDATE akten_records SET record_id = ? WHERE sequence_id = ?', [recordId, sequenceId]);
      await connection.commit();

      return {
        id: recordId,
        ...recordInput,
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  public async getHealth(): Promise<StorageHealth> {
    try {
      const pool = this.requirePool();
      await pool.query('SELECT 1');

      return {
        driver: this.driver,
        ok: true,
        detail: `${this.config.host}:${this.config.port}/${this.config.database}`,
      };
    } catch (error) {
      return {
        driver: this.driver,
        ok: false,
        detail: error instanceof Error ? error.message : 'MySQL nicht erreichbar',
      };
    }
  }

  private requirePool(): Pool {
    if (!this.pool) {
      throw new Error('MySQL-Pool wurde noch nicht initialisiert.');
    }

    return this.pool;
  }

  private async ensureDatabase(): Promise<void> {
    const connection = await mysql.createConnection({
      host: this.config.host,
      port: this.config.port,
      user: this.config.user,
      password: this.config.password,
      charset: 'utf8mb4',
    });

    try {
      await connection.query(
        `CREATE DATABASE IF NOT EXISTS \`${this.config.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
      );
    } finally {
      await connection.end();
    }
  }
  private mapRow(row: AktenRow): CaseRecord {
    return {
      id: row.record_id,
      caseTypeId: row.case_type_id,
      ...(row.panel_id ? { panelId: row.panel_id } : {}),
      subject: row.subject,
      createdAt: row.created_at,
      createdBy: {
        id: row.created_by_id,
        tag: row.created_by_tag,
        displayName: row.created_by_name,
      },
      values: JSON.parse(row.values_json) as Record<string, string>,
      searchText: row.search_text,
    };
  }
}
