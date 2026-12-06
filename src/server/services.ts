// Servicios de aplicación compartidos por las rutas Fastify y las páginas Astro (vía locals).
// Una sola instancia por proceso: un pool de base de datos y una instancia de Better Auth.
import { type Auth, createAuth, readSession, type SessionInfo } from '../modules/auth/index.ts';
import { createProfileService, type ProfileService } from '../modules/profiles/service.ts';
import { loadAppleSigner } from '../modules/wallet/apple/signer.ts';
import { loadGoogleWallet } from '../modules/wallet/google.ts';
import { createWalletService, type WalletService } from '../modules/wallet/service.ts';
import type { AppConfig } from '../platform/config.ts';
import { type Db, getDb } from '../platform/db/index.ts';
import { createMediaStore, type MediaStore } from '../platform/media/store.ts';

export type Services = {
  config: AppConfig;
  db: Db | null;
  /** null cuando la autenticación real no está configurada: /entrar funciona como maqueta. */
  auth: Auth | null;
  profiles: ProfileService | null;
  /** Archivos de fotos de perfil (disco o R2). null sin base de datos. */
  media: MediaStore | null;
  /** Pases Wallet. Se inicializa en buildApp (lee certificados del disco); null sin base de datos. */
  wallet: WalletService | null;
  /** Lee la sesión de unas cabeceras (y los Set-Cookie de renovación). Sin auth, siempre null. */
  readSession: (headers: Headers) => Promise<{ session: SessionInfo | null; setCookies: string[] }>;
};

const NO_SESSION = async () => ({ session: null, setCookies: [] as string[] });

export function createServices(config: AppConfig, overrides: { media?: MediaStore } = {}): Services {
  if (!config.databaseUrl) {
    return { config, db: null, auth: null, profiles: null, media: null, wallet: null, readSession: NO_SESSION };
  }
  const db = getDb(config.databaseUrl);
  const auth = config.auth.enabled ? createAuth(config, db) : null;
  const media = overrides.media ?? createMediaStore(config);
  return {
    config,
    db,
    auth,
    media,
    wallet: null,
    profiles: createProfileService(db, { media, mediaPrefix: config.media.prefix }),
    readSession: auth ? (headers) => readSession(auth, headers) : NO_SESSION,
  };
}

/**
 * Carga las identidades de Wallet (certificado de Apple y cuenta de servicio de Google) y crea el servicio.
 * Si faltan archivos, la plataforma queda not_configured. Una identidad inválida detiene el arranque en producción.
 */
export async function initWallet(services: Services, warn: (msg: string) => void): Promise<void> {
  const { config, db, profiles } = services;
  if (!db || !profiles || services.wallet) return;
  const apple = await loadAppleSigner(config.wallet.apple).catch((err: Error) => {
    if (config.env === 'production') throw err;
    warn(err.message);
    return null;
  });
  const google = await loadGoogleWallet(config.wallet.google);
  services.wallet = createWalletService({ db, config, profiles, apple, google });
}
