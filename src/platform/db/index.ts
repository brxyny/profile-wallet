// Conexión a PostgreSQL (un pool por proceso). `platform/` no conoce el dominio.
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

let pool: pg.Pool | undefined;
let db: Db | undefined;

export function getDb(url = process.env.DATABASE_URL): Db {
  if (db) return db;
  if (!url) throw new Error('DATABASE_URL no está definida');
  pool = new pg.Pool({ connectionString: url, max: 10, idleTimeoutMillis: 30_000 });
  db = drizzle(pool, { schema, casing: 'snake_case' });
  return db;
}

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export async function pingDb(): Promise<boolean> {
  try {
    await getDb();
    await pool!.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function closeDb(): Promise<void> {
  await pool?.end();
  pool = undefined;
  db = undefined;
}

export { schema };
