export type SqlValue = string | number | null;

/** The little of SQLite the app uses, so the same SQL runs on the phone and in Node tests. */
export interface Db {
  exec(sql: string): void;
  run(sql: string, ...params: SqlValue[]): { lastInsertRowId: number; changes: number };
  all<T>(sql: string, ...params: SqlValue[]): T[];
  get<T>(sql: string, ...params: SqlValue[]): T | null;
  /** Rolls back if `work` throws. Not nestable. */
  transaction<T>(work: () => T): T;
}
