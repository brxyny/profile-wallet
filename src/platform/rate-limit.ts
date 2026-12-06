// Contadores de ventana fija en PostgreSQL (ADR-0013). Un INSERT … ON CONFLICT atómico por comprobación.
import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { Db } from './db/index.ts';

export type Window = { seconds: number; max: number };
export type LimitCheck = { allowed: boolean; retryAfterSeconds: number; count: number };

/**
 * Suma 1 al contador de `key` en la ventana actual y dice si sigue dentro del límite.
 * Las claves que contienen datos personales (correo, IP) deben pasar por `hashKey`.
 */
export async function hit(db: Db, key: string, w: Window, now = new Date()): Promise<LimitCheck> {
  const start = Math.floor(now.getTime() / 1000 / w.seconds) * w.seconds;
  const windowStart = new Date(start * 1000);
  const result = await db.execute<{ count: number }>(sql`
    INSERT INTO rate_limit_counter (key, window_start, count)
    VALUES (${key}, ${windowStart}, 1)
    ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limit_counter.count + 1
    RETURNING count`);
  const count = Number(result.rows[0]?.count ?? 0);
  const retryAfterSeconds = Math.max(1, start + w.seconds - Math.floor(now.getTime() / 1000));
  return { allowed: count <= w.max, retryAfterSeconds, count };
}

/** Comprueba varias ventanas; si alguna se excede, devuelve la de mayor espera. */
export async function hitAll(db: Db, checks: { key: string; window: Window }[], now = new Date()): Promise<LimitCheck> {
  let worst: LimitCheck = { allowed: true, retryAfterSeconds: 0, count: 0 };
  for (const c of checks) {
    const r = await hit(db, c.key, c.window, now);
    if (!r.allowed && (worst.allowed || r.retryAfterSeconds > worst.retryAfterSeconds)) worst = r;
  }
  return worst;
}

/** Seudonimiza un dato personal para usarlo como clave (no reversible sin la sal). */
export function hashKey(value: string, salt: string): string {
  return createHash('sha256').update(`${salt}:${value.trim().toLowerCase()}`).digest('hex').slice(0, 32);
}

/** Borra ventanas vencidas (lo llamará el bucle de mantenimiento). */
export async function pruneCounters(db: Db, olderThanSeconds = 2 * 86400): Promise<void> {
  await db.execute(
    sql`DELETE FROM rate_limit_counter WHERE window_start < now() - make_interval(secs => ${olderThanSeconds})`,
  );
}

/** Para el intercambio, elimina regularmente los contadores seudonimizados una vez vencidos. */
export function startContactCounterPruner(db: Db, onError: () => void): () => void {
  const prune = () => void db.execute(sql`DELETE FROM rate_limit_counter WHERE key LIKE 'contact:%' AND window_start < now() - interval '2 days'`).catch(onError);
  const timer = setInterval(prune, 3600000);
  timer.unref();
  return () => clearInterval(timer);
}
