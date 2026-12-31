/**
 * In-memory SQLite database with the same async API the app uses from
 * expo-sqlite, backed by Node's built-in node:sqlite. Loaded through
 * process.getBuiltinModule so Jest's resolver doesn't need to know about it.
 */

type Params = unknown[];

export interface TestDb {
  raw: any;
  runAsync: (sql: string, params?: Params) => Promise<any>;
  getFirstAsync: <T = any>(sql: string, params?: Params) => Promise<T | null>;
  getAllAsync: <T = any>(sql: string, params?: Params) => Promise<T[]>;
  execAsync: (sql: string) => Promise<void>;
  withTransactionAsync: (fn: () => Promise<void>) => Promise<void>;
}

export function createTestDb(): TestDb {
  const { DatabaseSync } = (process as any).getBuiltinModule('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const flat = (params?: Params) => (params ?? []) as any[];

  return {
    raw,
    runAsync: async (sql, params) => raw.prepare(sql).run(...flat(params)),
    getFirstAsync: async (sql, params) => raw.prepare(sql).get(...flat(params)) ?? null,
    getAllAsync: async (sql, params) => raw.prepare(sql).all(...flat(params)),
    execAsync: async (sql) => {
      raw.exec(sql);
    },
    withTransactionAsync: async (fn) => {
      raw.exec('BEGIN');
      try {
        await fn();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

/** Builds the app schema (tables, views, additive columns) in a test db. */
export async function applySchema(db: TestDb) {
  const { databaseMigrations, columnMigrations } = jest.requireActual('@/utils/database');
  for (const sql of databaseMigrations) await db.execAsync(sql);
  for (const sql of columnMigrations) await db.execAsync(sql);
  await db.execAsync(`CREATE TABLE IF NOT EXISTS outbox (
    id TEXT PRIMARY KEY NOT NULL, type TEXT NOT NULL, payload TEXT NOT NULL,
    createdAt INTEGER NOT NULL, retryCount INTEGER DEFAULT 0
  )`);
}

/** Fakes only Date so awaits, timers and microtasks keep working. */
export function setNow(localDate: string, time = '10:00') {
  const [y, m, d] = localDate.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  jest.setSystemTime(new Date(y, m - 1, d, hh, mm));
}

export function useFakeDate() {
  jest.useFakeTimers({
    doNotFake: [
      'nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout',
      'setInterval', 'clearInterval', 'queueMicrotask', 'hrtime', 'performance',
      'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback',
    ],
  });
}
