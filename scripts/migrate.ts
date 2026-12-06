// Ejecutor de migraciones SQL (ADR-0003), adaptado de PoloLoyalty (scripts/migrate.mjs).
// - Aplica migrations/NNNN_*.sql en orden, en UNA transacción, con un candado consultivo.
// - Registra el checksum de cada archivo: si una migración ya aplicada cambió, aborta.
// - Usa DATABASE_MIGRATION_URL (rol con DDL) y, si no existe, DATABASE_URL (solo en desarrollo).
// Uso: npm run db:migrate
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';

const DIR = fileURLToPath(new URL('../migrations/', import.meta.url));
const LOCK_KEY = 70_421; // propio de este proyecto

export async function migrate(
  connectionString: string,
  opts: { production?: boolean; log?: (m: string) => void } = {},
) {
  const log = opts.log ?? console.log;
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    if (opts.production) {
      const { rows } = await client.query<{ rolsuper: boolean }>(
        'SELECT rolsuper FROM pg_roles WHERE rolname = current_user',
      );
      if (rows[0]?.rolsuper) throw new Error('En producción el migrador no debe ser superusuario.');
    }
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const files = (await readdir(DIR)).filter((n) => /^\d{4}_[\w-]+\.sql$/.test(n)).sort();
    let applied = 0;
    for (const name of files) {
      const source = await readFile(new URL(name, new URL('../migrations/', import.meta.url)), 'utf8');
      const checksum = createHash('sha256').update(source.replace(/\r\n/g, '\n')).digest('hex');
      const { rows } = await client.query<{ checksum: string }>(
        'SELECT checksum FROM schema_migrations WHERE name = $1',
        [name],
      );
      if (rows[0]) {
        if (rows[0].checksum !== checksum) throw new Error(`Migración ya aplicada y modificada: ${name}`);
        continue;
      }
      await client.query(source);
      await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [name, checksum]);
      log(`Aplicada ${name}`);
      applied++;
    }
    await client.query('COMMIT');
    log(applied ? `${applied} migración(es) aplicada(s).` : 'Base de datos al día.');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.DATABASE_MIGRATION_URL || process.env.DATABASE_URL;
  if (!url) {
    console.error('Falta DATABASE_MIGRATION_URL o DATABASE_URL.');
    process.exit(1);
  }
  migrate(url, { production: process.env.NODE_ENV === 'production' }).catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
