import { openDatabaseSync } from 'expo-sqlite';
import { useMemo, useSyncExternalStore } from 'react';
import type { Db, SqlValue } from '../data/db';
import { refile } from '../data/ingest';
import { migrate } from '../data/schema';

const sqlite = openDatabaseSync('finance.db');

export const db: Db = {
  exec: (sql) => sqlite.execSync(sql),
  run: (sql, ...params: SqlValue[]) => sqlite.runSync(sql, ...params),
  all: <T>(sql: string, ...params: SqlValue[]) => sqlite.getAllSync<T>(sql, ...params),
  get: <T>(sql: string, ...params: SqlValue[]) => sqlite.getFirstSync<T>(sql, ...params),
  transaction: <T>(work: () => T) => {
    let result!: T;
    sqlite.withTransactionSync(() => { result = work(); });
    return result;
  },
};
migrate(db);
refile(db);

let version = 0;
const listeners = new Set<() => void>();

/** Call after writing, so screens on show read again. */
export function dataChanged(): void {
  version++;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** Runs a query and repeats it whenever the data or `deps` change. */
export function useQuery<T>(query: (db: Db) => T, deps: unknown[] = []): T {
  const current = useSyncExternalStore(subscribe, () => version);
  // The caller lists what `query` depends on, as with useMemo.
  // eslint-disable-next-line react-hooks/use-memo, react-hooks/exhaustive-deps
  return useMemo(() => query(db), [current, ...deps]);
}

/** Writes, then refreshes the screens. */
export function change<T>(write: (db: Db) => T): T {
  const result = write(db);
  dataChanged();
  return result;
}
