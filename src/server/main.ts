// Arranque: `npm run build` y luego `node src/server/main.ts` (Node 24 ejecuta TypeScript sin compilar).
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../platform/config.ts';
import { type AstroHandler, buildApp } from './app.ts';

const config = loadConfig();
// Lo genera `astro build`; se importa por URL para no depender de que exista al compilar.
const entry = new URL('../../dist/server/entry.mjs', import.meta.url);
const { handler } = (await import(entry.href)) as { handler: AstroHandler };

const app = await buildApp({
  config,
  astroHandler: handler,
  clientDir: fileURLToPath(new URL('../../dist/client/', import.meta.url)),
});

// R7: un único manejador de rechazos no atendidos.
process.removeAllListeners('unhandledRejection');
process.on('unhandledRejection', (err) => app.log.error({ err }, 'unhandledRejection'));

let closing = false;
async function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  app.log.info({ signal }, 'apagando: esperando peticiones en curso');
  setTimeout(() => process.exit(1), 10_000).unref();
  await app.close();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

await app.listen({ host: config.host, port: config.port });
app.log.info({ demo: config.demoMode, appName: config.appName }, 'listo');
