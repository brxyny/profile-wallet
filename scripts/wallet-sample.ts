// Genera un pase real de un perfil para probarlo en un teléfono (fase D), con las identidades de secrets/.
// Uso: npm run wallet:sample -- <slug> [--sin-foto] [--solo-apple] [--solo-google]
// - Apple: escribe out/<slug>.pkpass (envíalo al iPhone por AirDrop o correo y ábrelo).
// - Google: crea o actualiza la clase y el objeto en el issuer, y muestra el enlace "Guardar en Google Wallet".
// Mientras el dominio corto no sea definitivo, ambos pases llevan la marca "VISTA PREVIA".
import { mkdir, writeFile } from 'node:fs/promises';
import { and, eq } from 'drizzle-orm';
import { loadConfig } from '../src/platform/config.ts';
import { closeDb, schema } from '../src/platform/db/index.ts';
import { createServices, initWallet } from '../src/server/services.ts';

const args = process.argv.slice(2);
const slug = args.find((a) => !a.startsWith('--'));
if (!slug) {
  console.error('Uso: npm run wallet:sample -- <slug> [--sin-foto] [--solo-apple] [--solo-google]');
  process.exit(1);
}
const includePhoto = !args.includes('--sin-foto');
const doApple = !args.includes('--solo-google');
const doGoogle = !args.includes('--solo-apple');

const config = loadConfig();
const services = createServices(config);
await initWallet(services, (m) => console.warn(`[wallet] ${m}`));
const { db, wallet } = services;
if (!db || !wallet) throw new Error('Falta DATABASE_URL');

const [row] = await db
  .select({ userId: schema.profile.userId })
  .from(schema.slugRegistry)
  .innerJoin(schema.profile, eq(schema.profile.id, schema.slugRegistry.profileId))
  .where(and(eq(schema.slugRegistry.slug, slug), eq(schema.slugRegistry.kind, 'current')))
  .limit(1);
if (!row) throw new Error(`No existe el perfil /${slug}`);

console.log(`Perfil /${slug} · foto: ${includePhoto ? 'sí' : 'no'}`);
console.log('Estado:', JSON.stringify(await wallet.status(row.userId)));

try {
  if (doApple) {
    const { serial } = await wallet.issueApple(row.userId, includePhoto);
    const bytes = await wallet.applePkpass(row.userId, serial);
    await mkdir('out', { recursive: true });
    const file = `out/${slug}.pkpass`;
    await writeFile(file, bytes);
    console.log(`Apple: ${file} (${Math.round(bytes.length / 1024)} KB)`);
  }
  if (doGoogle) {
    const { saveUrl } = await wallet.issueGoogle(row.userId, includePhoto);
    console.log(`Google: ${saveUrl}`);
  }
} finally {
  await closeDb();
}
