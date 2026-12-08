import postgres from "postgres";
import { config } from "./config.ts";

// int8 and numeric come back as numbers: ids and scores in this schema stay far below 2^53.
const numberType = (oid: number) => ({
  to: oid,
  from: [oid],
  serialize: (value: unknown) => String(value),
  parse: (value: string) => Number(value),
});

// Common postgres client options
const clientOptions: postgres.Options<{}> = {
  // prepare: false is required for PgBouncer transaction pooling mode
  prepare: false,
  max: Number(process.env.DATABASE_POOL_MAX || 15),
  idle_timeout: 600,
  connect_timeout: 10,
  onnotice: () => {},
  types: {
    int8: numberType(20),
    numeric: numberType(1700),
  },
};

// Primary write connection pool (routed through PgBouncer or primary DB)
export const sql = postgres(config.databaseUrl, clientOptions);

// Optional read replica connection pool for scaling read queries (100K DAU architecture)
export const readSql = process.env.DATABASE_READ_URL
  ? postgres(process.env.DATABASE_READ_URL, clientOptions)
  : sql;

export type Sql = typeof sql;
export type Tx = postgres.TransactionSql;
export type Db = Sql | Tx;

/**
 * Runs queries with plans made for their actual values. A cached generic plan cannot tell a
 * two-character search term (no usable trigram) from a longer one and would scan the whole trigram
 * index, so every search goes through here.
 */
export function withCustomPlans<T>(fn: (db: Tx) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    await tx`SET LOCAL plan_cache_mode = force_custom_plan`;
    return fn(tx);
  }) as Promise<T>;
}

export async function closeDb(): Promise<void> {
  await sql.end({ timeout: 5 });
  if (readSql !== sql) {
    await readSql.end({ timeout: 5 });
  }
}

/** First row of a query that always returns one (aggregates). */
export function one<T>(rows: readonly T[]): T {
  const row = rows[0];
  if (row === undefined) throw new Error("expected one row");
  return row;
}
