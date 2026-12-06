// Emisión de pases Wallet (fase D, docs/06). Un pase vigente por perfil y plataforma.
// Reglas antiabuso (docs/06 §5): perfil publicado, cuenta con antigüedad mínima, cuota diaria por plataforma
// y nombre u organización sin términos protegidos. La foto es opcional (D-W3) y la decide el titular.
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { and, eq, ne, sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { type AppConfig, isShortDomainConfirmed } from '../../platform/config.ts';
import { type Db, schema } from '../../platform/db/index.ts';
import { AppError } from '../../platform/errors.ts';
import { limits } from '../../platform/limits.ts';
import { hit } from '../../platform/rate-limit.ts';
import { asPublic } from '../profiles/public-view.ts';
import type { ProfileService } from '../profiles/service.ts';
import { shortUrl } from '../share/qr.ts';
import { applePassJson } from './apple/pass.ts';
import type { AppleSigner } from './apple/signer.ts';
import type { GoogleWallet } from './google.ts';
import { genericObject } from './google.ts';
import { appleThumbnails, brandImages, googlePhoto } from './images.ts';
import { passModel } from './model.ts';

const { walletPass, user, protectedTerm } = schema;

export type Platform = 'apple' | 'google';
export type WalletReason =
  | 'not_configured'
  | 'domain_not_final'
  | 'account_too_new'
  | 'quota'
  | 'not_published'
  | 'review_required';
export type WalletStatus = {
  apple: { available: boolean; reason?: WalletReason };
  google: { available: boolean; reason?: WalletReason };
  /** El QR del pase usa un dominio que aún no es definitivo: el pase lleva la marca "vista previa". */
  preview: boolean;
  hasPhoto: boolean;
  passes: { platform: Platform; status: 'issued' | 'saved' | 'revoked'; includePhoto: boolean; updatedAt: string }[];
};

export type WalletDeps = {
  db: Db;
  config: AppConfig;
  profiles: ProfileService;
  apple: AppleSigner | null;
  google: GoogleWallet | null;
};

export function createWalletService({ db, config, profiles, apple, google }: WalletDeps) {
  const L = limits();
  const preview = !isShortDomainConfirmed(config);

  /** Token del web service de Apple derivado del serial: estable entre regeneraciones y sin guardarlo en claro. */
  const appleToken = (serial: string) =>
    createHmac('sha256', config.auth.secret || 'dev')
      .update(`apple-pass:${serial}`)
      .digest('base64url');

  async function context(userId: string) {
    const owner = await profiles.getOwn(userId);
    const links = await profiles.listLinks(userId);
    return { owner, view: asPublic(owner, links) };
  }

  /** Motivo por el que no se puede emitir (o null). No consume cuota. */
  async function blocker(userId: string, platform: Platform): Promise<WalletReason | null> {
    if (platform === 'apple' ? !apple : !google) return 'not_configured';
    // En producción el QR del pase no puede cambiar después: exige el dominio corto definitivo.
    if (preview && config.env === 'production') return 'domain_not_final';
    const { owner } = await context(userId);
    if (owner.status !== 'published') return 'not_published';
    const [u] = await db.select({ createdAt: user.createdAt }).from(user).where(eq(user.id, userId)).limit(1);
    if (!u || Date.now() - u.createdAt.getTime() < L.WALLET_MIN_ACCOUNT_AGE_HOURS * 3_600_000) return 'account_too_new';
    const haystack = `${owner.displayName} ${owner.organization ?? ''}`.toLowerCase();
    const [term] = await db
      .select({ term: protectedTerm.term })
      .from(protectedTerm)
      .where(sql`position(lower(${protectedTerm.term}) in ${haystack}) > 0`)
      .limit(1);
    if (term) return 'review_required';
    return null;
  }

  async function guard(userId: string, platform: Platform) {
    const reason = await blocker(userId, platform);
    if (reason) throw new AppError(reason === 'not_configured' ? 503 : 409, `wallet_${reason}`);
    const q = await hit(db, `wallet:${platform}:${userId}`, { seconds: 86_400, max: L.WALLET_ISSUES_PER_DAY });
    if (!q.allowed) throw new AppError(429, 'wallet_quota', { retryAfter: q.retryAfterSeconds });
  }

  /** Pase vigente de la plataforma, o uno nuevo. Guarda la preferencia de foto. */
  async function upsertPass(profileId: string, platform: Platform, includePhoto: boolean, version: number) {
    const [current] = await db
      .select()
      .from(walletPass)
      .where(
        and(eq(walletPass.profileId, profileId), eq(walletPass.platform, platform), ne(walletPass.status, 'revoked')),
      )
      .limit(1);
    if (current) {
      const [row] = await db
        .update(walletPass)
        .set({ includePhoto, contentVersion: version, updatedAt: new Date() })
        .where(eq(walletPass.id, current.id))
        .returning();
      return row!;
    }
    const serial = randomUUID();
    const [row] = await db
      .insert(walletPass)
      .values({
        id: uuidv7(),
        profileId,
        platform,
        serial,
        includePhoto,
        contentVersion: version,
        appleAuthTokenHash: platform === 'apple' ? createHash('sha256').update(appleToken(serial)).digest() : null,
        googleObjectId: platform === 'google' ? `${google!.issuerId}.card_${serial.replaceAll('-', '')}` : null,
      })
      .returning();
    return row!;
  }

  return {
    async status(userId: string): Promise<WalletStatus> {
      const { owner } = await context(userId);
      const rows = await db
        .select()
        .from(walletPass)
        .where(and(eq(walletPass.profileId, owner.id), ne(walletPass.status, 'revoked')));
      const side = async (p: Platform) => {
        const reason = await blocker(userId, p);
        return reason ? { available: false, reason } : { available: true };
      };
      return {
        apple: await side('apple'),
        google: await side('google'),
        preview,
        hasPhoto: Boolean(owner.avatar),
        passes: rows.map((r) => ({
          platform: r.platform,
          status: r.status,
          includePhoto: r.includePhoto,
          updatedAt: r.updatedAt.toISOString(),
        })),
      };
    },

    /** Registra (o actualiza) el pase de Apple y devuelve su serial; el .pkpass se genera al descargarlo. */
    async issueApple(userId: string, includePhoto: boolean): Promise<{ serial: string }> {
      await guard(userId, 'apple');
      const { owner } = await context(userId);
      const row = await upsertPass(owner.id, 'apple', includePhoto, owner.contentVersion);
      return { serial: row.serial };
    },

    /** .pkpass firmado con los datos vigentes del perfil. Solo para su dueño. */
    async applePkpass(userId: string, serial: string): Promise<Uint8Array> {
      if (!apple) throw new AppError(503, 'wallet_not_configured');
      const { owner, view } = await context(userId);
      const [row] = await db
        .select()
        .from(walletPass)
        .where(and(eq(walletPass.serial, serial), eq(walletPass.profileId, owner.id), eq(walletPass.platform, 'apple')))
        .limit(1);
      if (!row) throw new AppError(404, 'not_found');
      const model = passModel(view, config, { revoked: row.status === 'revoked' });
      const pass = applePassJson(model, { passTypeId: apple.passTypeId, teamId: apple.teamId, serial }, { preview });
      // Actualizaciones por web service: Apple exige https, así que en local el pase queda estático.
      if (config.publicBaseUrl.startsWith('https://')) {
        pass.webServiceURL = `${config.publicBaseUrl}/wallet/apple`;
        pass.authenticationToken = appleToken(serial);
      }
      const images = { ...(await brandImages()) };
      if (row.includePhoto && row.status !== 'revoked') {
        const photo = await profiles.readAvatar(userId);
        if (photo) Object.assign(images, await appleThumbnails(photo, owner.theme.avatarShape));
      }
      return apple.buildPkpass(pass, images);
    },

    /** Crea o actualiza el objeto en Google (subiendo la foto si corresponde) y devuelve el enlace de guardado. */
    async issueGoogle(userId: string, includePhoto: boolean): Promise<{ saveUrl: string }> {
      await guard(userId, 'google');
      if (!google) throw new AppError(503, 'wallet_not_configured');
      const { owner, view } = await context(userId);
      const row = await upsertPass(owner.id, 'google', includePhoto, owner.contentVersion);
      const objectId = row.googleObjectId!;
      await google.ensureClass();
      let privateImageId: string | null = null;
      if (includePhoto) {
        const photo = await profiles.readAvatar(userId);
        // Cada imagen privada sirve para un solo objeto: se sube de nuevo en cada emisión.
        if (photo) privateImageId = await google.uploadPrivateImage(await googlePhoto(photo));
      }
      const model = passModel(view, config);
      const object = genericObject(
        model,
        { issuerId: google.issuerId, objectSuffix: objectId.slice(google.issuerId.length + 1) },
        {
          privateImageId,
          profileUrl: `${config.publicBaseUrl}/${owner.slug}`,
          displayName: owner.displayName,
          preview,
        },
      );
      await google.upsertObject(object);
      return { saveUrl: await google.saveUrl(objectId, [config.publicBaseUrl]) };
    },

    /** URL corta del QR (la misma del pase), útil para mostrarla junto al botón. */
    qrUrl(shortCode: string) {
      return shortUrl(config.shortBaseUrl, shortCode);
    },
  };
}

export type WalletService = ReturnType<typeof createWalletService>;
