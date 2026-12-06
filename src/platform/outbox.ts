// Ejecutor del outbox (ADR-0014). Toma tareas pendientes de los tipos que sabe manejar, con
// FOR UPDATE SKIP LOCKED (varias instancias no se pisan), y reintenta con espera creciente.
// Los tipos sin manejador (p. ej. `cdn.purge_*` hasta que exista el adaptador de CDN, F-04) quedan pendientes.
import { and, eq, inArray, sql } from 'drizzle-orm';
import { type Db, schema } from './db/index.ts';

const { outboxJob } = schema;

export type OutboxHandler = (payload: Record<string, unknown>) => Promise<void>;

const MAX_ATTEMPTS = 8;

/** Procesa hasta `batch` tareas listas. Devuelve cuántas terminó (bien o mal). */
export async function runOutboxOnce(
  db: Db,
  handlers: Record<string, OutboxHandler>,
  opts: { batch?: number; log?: (msg: string, extra?: unknown) => void } = {},
): Promise<number> {
  const kinds = Object.keys(handlers);
  if (!kinds.length) return 0;
  return db.transaction(async (tx) => {
    const jobs = await tx
      .select()
      .from(outboxJob)
      .where(and(eq(outboxJob.status, 'pending'), inArray(outboxJob.kind, kinds), sql`${outboxJob.runAfter} <= now()`))
      .orderBy(outboxJob.id)
      .limit(opts.batch ?? 20)
      .for('update', { skipLocked: true });
    for (const job of jobs) {
      try {
        await handlers[job.kind]!(job.payload as Record<string, unknown>);
        await tx.update(outboxJob).set({ status: 'done', doneAt: new Date() }).where(eq(outboxJob.id, job.id));
      } catch (err) {
        const attempts = job.attempts + 1;
        const dead = attempts >= MAX_ATTEMPTS;
        opts.log?.('outbox: tarea fallida', { id: job.id, kind: job.kind, attempts, dead, err: String(err) });
        await tx
          .update(outboxJob)
          .set({
            attempts,
            status: dead ? 'dead' : 'pending',
            lastError: String(err).slice(0, 500),
            // 30 s, 1 min, 2 min… hasta ~1 h.
            runAfter: sql`now() + make_interval(secs => ${Math.min(3600, 30 * 2 ** (attempts - 1))})`,
          })
          .where(eq(outboxJob.id, job.id));
      }
    }
    return jobs.length;
  });
}

/** Bucle en segundo plano. Devuelve la función para detenerlo. */
export function startOutbox(
  db: Db,
  handlers: Record<string, OutboxHandler>,
  log: (msg: string, extra?: unknown) => void,
  everyMs = 5000,
): () => void {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      while ((await runOutboxOnce(db, handlers, { log })) > 0) {
        /* vacía la cola antes de esperar */
      }
    } catch (err) {
      log('outbox: error del ejecutor', { err: String(err) });
    } finally {
      running = false;
    }
  }, everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
