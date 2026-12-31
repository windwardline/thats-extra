/** A query inside an open transaction. Returns the rows. */
export type Tx = { query<R>(sql: string, params?: unknown[]): Promise<R[]> };

/** The only thing the app can do with the database is open a transaction. */
export type Db = { transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> };
