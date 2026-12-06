// Servicio de perfiles (P-01/P-02). La autorización es por dueño: todo se resuelve con WHERE user_id = :sesión.
// Las mutaciones públicas suben content_version y encolan la purga de CDN en la MISMA transacción (ADR-0007/0014).
import { randomInt } from 'node:crypto';
import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { type Db, schema, type Tx } from '../../platform/db/index.ts';
import { AppError, notFound } from '../../platform/errors.ts';
import { limits } from '../../platform/limits.ts';
import type { MediaStore } from '../../platform/media/store.ts';
import { hit } from '../../platform/rate-limit.ts';
import { checkUrl } from '../links/url.ts';
import { AVATAR_SIZES, avatarUrls, processAvatar, variantKey } from '../media/avatar.ts';
import { decorationKey, decorationUrl, processDecoration, type DecorationSlot } from '../media/decoration.ts';
import { checkSlugShape, RESERVED_SLUGS, skeleton } from '../share/slug.ts';
import type { LinkKind, Platform, ProfileTheme, TemplateId } from './catalog.ts';
import { TEMPLATES } from './catalog.ts';
import type { PublicProfile, SlugResolution } from './types.ts';
import type { CreateProfileInput, LinkInput, LinkPatch, UpdateProfileInput } from './validation.ts';

const { profile, slugRegistry, shareCode, profileLink, user, outboxJob, auditEvent, blockedDomain, media } = schema;

export { PRIVACY_VERSION, TERMS_VERSION } from '../legal.ts';

const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function newShortCode(): string {
  let s = '';
  for (let i = 0; i < 8; i++) s += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return s;
}

/** Vista del dueño (docs/03, esquema `Profile`). Incluye campos privados. */
export type OwnerProfile = {
  id: string;
  status: 'draft' | 'published' | 'unpublished' | 'suspended';
  slug: string;
  shortCode: string;
  displayName: string;
  headline: string | null;
  bio: string | null;
  organization: string | null;
  locationText: string | null;
  avatar: { url128: string; url256: string; url512: string } | null;
  cover: string | null;
  backgroundImage: string | null;
  template: TemplateId;
  theme: ProfileTheme;
  contact: {
    email: string | null;
    showEmail: boolean;
    phoneE164: string | null;
    showPhone: boolean;
    whatsappEnabled: boolean;
  };
  acceptsContacts: boolean;
  indexable: boolean;
  contentVersion: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Enlace tal como lo ve su dueño (incluye los ocultos). */
export type OwnerLink = {
  id: string;
  kind: LinkKind;
  platform: Platform | null;
  label: string;
  description: string | null;
  url: string;
  visible: boolean;
  position: number;
};

/** Datos del cambio de dirección (F5): anteriores y cambios que quedan en la ventana de 30 días. */
export type SlugInfo = { current: string; previous: string[]; changesLeft: number };

export type SlugAvailability = {
  available: boolean;
  reason?: 'taken' | 'reserved' | 'invalid' | 'confusable';
  suggestions?: string[];
};

export type ProfileServiceOptions = {
  /** Sin almacenamiento configurado, subir foto responde 503. */
  media?: MediaStore | null;
  /** Prefijo de claves del entorno (`development/`, `prod/`…). */
  mediaPrefix?: string;
};

/** Variante pública para <img srcset>. */
export function avatarImage(sha256: string): { src: string; srcset: string } {
  const u = avatarUrls(sha256);
  return { src: u.url256, srcset: `${u.url128} 128w, ${u.url256} 256w, ${u.url512} 512w` };
}

export function createProfileService(db: Db, opts: ProfileServiceOptions = {}) {
  const L = limits();
  const store = opts.media ?? null;
  const mediaPrefix = opts.mediaPrefix ?? '';

  async function avatarSha(tx: Db | Tx, mediaId: string | null): Promise<string | null> {
    if (!mediaId) return null;
    const [m] = await tx.select({ sha: media.sha256 }).from(media).where(eq(media.id, mediaId)).limit(1);
    return m?.sha ?? null;
  }

  /** Borra la fila de un avatar y encola el borrado de sus archivos y la purga de sus URLs (ADR-0010). */
  async function dropMedia(tx: Tx, mediaId: string) {
    const [m] = await tx.delete(media).where(eq(media.id, mediaId)).returning();
    if (!m) return;
    await tx.insert(outboxJob).values([
      { kind: 'media.delete', payload: { keys: m.kind === 'avatar' ? AVATAR_SIZES.map((s) => variantKey(m.storageKey, s)) : [decorationKey(m.storageKey)] } },
      { kind: 'cdn.purge_urls', payload: { paths: m.kind === 'avatar' ? Object.values(avatarUrls(m.sha256)) : [decorationUrl(m.sha256)] } },
    ]);
  }

  async function blockedSet(tx: Db | Tx): Promise<Set<string>> {
    const rows = await tx.select({ d: blockedDomain.domain }).from(blockedDomain);
    return new Set(rows.map((r) => r.d.toLowerCase()));
  }

  async function slugState(tx: Db | Tx, slug: string): Promise<SlugAvailability> {
    const shape = checkSlugShape(slug);
    if (shape === 'invalid') return { available: false, reason: 'invalid' };
    if (shape === 'reserved') return { available: false, reason: 'reserved' };
    const [taken] = await tx
      .select({ kind: slugRegistry.kind })
      .from(slugRegistry)
      .where(eq(slugRegistry.slug, slug))
      .limit(1);
    if (taken) return { available: false, reason: taken.kind === 'reserved' ? 'reserved' : 'taken' };
    // Confusión con un slug reservado por el equipo (p. ej. marcas): mismo esqueleto.
    const [conf] = await tx
      .select({ slug: slugRegistry.slug })
      .from(slugRegistry)
      .where(and(eq(slugRegistry.skeleton, skeleton(slug)), eq(slugRegistry.kind, 'reserved')))
      .limit(1);
    if (conf) return { available: false, reason: 'confusable' };
    return { available: true };
  }

  async function suggest(tx: Db | Tx, base: string): Promise<string[]> {
    const root = base.replace(/-+$/, '').slice(0, 24) || 'perfil';
    const year = new Date().getFullYear() % 100;
    const candidates = [`${root}-${year}`, `${root}-pro`, `${root}-pe`, `hola-${root}`, `${root}-${randomInt(10, 99)}`];
    const ok = candidates.filter((c) => checkSlugShape(c) === 'ok');
    if (!ok.length) return [];
    const used = await tx.select({ slug: slugRegistry.slug }).from(slugRegistry).where(inArray(slugRegistry.slug, ok));
    const usedSet = new Set(used.map((u) => u.slug));
    return ok.filter((c) => !usedSet.has(c)).slice(0, 3);
  }

  async function toOwner(tx: Db | Tx, row: typeof profile.$inferSelect): Promise<OwnerProfile> {
    const [s] = await tx
      .select({ slug: slugRegistry.slug })
      .from(slugRegistry)
      .where(and(eq(slugRegistry.profileId, row.id), eq(slugRegistry.kind, 'current')))
      .limit(1);
    const [c] = await tx
      .select({ code: shareCode.code })
      .from(shareCode)
      .where(
        and(eq(shareCode.profileId, row.id), sql`${shareCode.variantId} IS NULL AND ${shareCode.revokedAt} IS NULL`),
      )
      .limit(1);
    return {
      id: row.id,
      status: row.status,
      slug: s?.slug ?? '',
      shortCode: c?.code ?? '',
      displayName: row.displayName,
      headline: row.headline,
      bio: row.bio,
      organization: row.organization,
      locationText: row.locationText,
      avatar: await avatarSha(tx, row.avatarMediaId).then((sha) => (sha ? avatarUrls(sha) : null)),
      cover: await avatarSha(tx, row.coverMediaId).then((sha) => sha ? decorationUrl(sha) : null),
      backgroundImage: await avatarSha(tx, row.backgroundMediaId).then((sha) => sha ? decorationUrl(sha) : null),
      template: row.template as TemplateId,
      theme: row.theme as ProfileTheme,
      contact: {
        email: row.contactEmail,
        showEmail: row.showEmail,
        phoneE164: row.phoneE164,
        showPhone: row.showPhone,
        whatsappEnabled: row.whatsappEnabled,
      },
      acceptsContacts: row.acceptsContacts,
      indexable: row.indexable,
      contentVersion: row.contentVersion,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  function toLink(l: typeof profileLink.$inferSelect): OwnerLink {
    return {
      id: l.id,
      kind: l.kind,
      platform: (l.platform ?? null) as Platform | null,
      label: l.label,
      description: l.description,
      url: l.url,
      visible: l.visible,
      position: l.position,
    };
  }

  /** Un cambio en el contenido público: sube la versión y, si está publicado, encola la purga. */
  async function touch(tx: Tx, row: typeof profile.$inferSelect) {
    await tx
      .update(profile)
      .set({ updatedAt: new Date(), contentVersion: sql`${profile.contentVersion} + 1` })
      .where(eq(profile.id, row.id));
    if (row.status === 'published') await enqueuePurge(tx, row.id);
  }

  /** Bloquea la fila del perfil del dueño hasta el fin de la transacción (serializa cambios concurrentes). */
  async function lockOwned(tx: Tx, userId: string) {
    const [row] = await tx.select().from(profile).where(eq(profile.userId, userId)).for('update').limit(1);
    if (!row) throw notFound();
    if (row.status === 'suspended') throw new AppError(403, 'profile_suspended');
    return row;
  }

  const SLUG_WINDOW_MS = 30 * 86_400_000;

  /** Cambios de dirección en los últimos 30 días, contados en la auditoría (no en el registro, que se reutiliza). */
  async function slugChanges(tx: Db | Tx, profileId: string): Promise<Date[]> {
    const rows = await tx
      .select({ at: auditEvent.createdAt })
      .from(auditEvent)
      .where(
        and(
          eq(auditEvent.targetId, profileId),
          eq(auditEvent.action, 'profile.slug_change'),
          sql`${auditEvent.createdAt} > now() - interval '30 days'`,
        ),
      )
      .orderBy(asc(auditEvent.createdAt));
    return rows.map((r) => r.at);
  }

  async function normalizeLinkUrl(tx: Db | Tx, url: string | undefined) {
    if (url === undefined) return { url: undefined };
    const check = checkUrl(url, await blockedSet(tx), L.URL_MAX);
    if (!check.ok) throw new AppError(422, check.reason, { errors: [{ path: 'url', message: check.reason }] });
    return { url: check.url };
  }

  async function ownedRow(tx: Db | Tx, userId: string) {
    const [row] = await tx.select().from(profile).where(eq(profile.userId, userId)).limit(1);
    if (!row) throw notFound();
    return row;
  }

  async function enqueuePurge(tx: Tx, profileId: string) {
    await tx.insert(outboxJob).values({ kind: 'cdn.purge_tags', payload: { tags: [`p-${profileId}`] } });
  }

  async function audit(
    tx: Tx,
    actorId: string,
    action: string,
    targetId: string,
    metadata: Record<string, unknown> = {},
  ) {
    await tx
      .insert(auditEvent)
      .values({ actorType: 'user', actorId, action, targetType: 'profile', targetId, metadata });
  }

  /** Coherencia de los interruptores de contacto con los datos (los CHECK de la base dan la última palabra). */
  function contactErrors(p: {
    contactEmail?: string | null;
    showEmail?: boolean;
    phoneE164?: string | null;
    showPhone?: boolean;
    whatsappEnabled?: boolean;
  }) {
    const errors: { path: string; message: string }[] = [];
    if (p.showEmail && !p.contactEmail) errors.push({ path: 'contactEmail', message: 'required' });
    if ((p.showPhone || p.whatsappEnabled) && !p.phoneE164) errors.push({ path: 'phoneE164', message: 'required' });
    return errors;
  }

  return {
    async completeOnboarding(userId: string, input: { termsVersion: string; privacyVersion: string }) {
      await db
        .update(user)
        .set({
          ageConfirmedAt: new Date(),
          termsVersion: input.termsVersion,
          privacyVersion: input.privacyVersion,
          updatedAt: new Date(),
        })
        .where(eq(user.id, userId));
    },

    async isOnboarded(userId: string): Promise<boolean> {
      const [u] = await db.select({ at: user.ageConfirmedAt }).from(user).where(eq(user.id, userId)).limit(1);
      return Boolean(u?.at);
    },

    async hasProfile(userId: string): Promise<boolean> {
      const [p] = await db.select({ id: profile.id }).from(profile).where(eq(profile.userId, userId)).limit(1);
      return Boolean(p);
    },

    async slugAvailability(rawSlug: string): Promise<SlugAvailability> {
      const slug = rawSlug.normalize('NFKC').trim().toLowerCase();
      const state = await slugState(db, slug);
      // Solo se sugieren alternativas para un slug ocupado; para uno reservado o confundible no se insiste.
      if (state.reason !== 'taken') return state;
      return { ...state, suggestions: await suggest(db, slug) };
    },

    async getOwn(userId: string): Promise<OwnerProfile> {
      return toOwner(db, await ownedRow(db, userId));
    },

    async create(userId: string, input: CreateProfileInput): Promise<OwnerProfile> {
      const errors = contactErrors(input);
      const blocked = await blockedSet(db);
      const links = input.links.map((l, i) => {
        const check = checkUrl(l.url, blocked, L.URL_MAX);
        if (!check.ok) errors.push({ path: `links.${i}.url`, message: check.reason });
        return { ...l, url: check.ok ? check.url : l.url };
      });
      if (errors.length) throw new AppError(422, 'validation_failed', { errors });

      return db.transaction(async (tx) => {
        const [u] = await tx.select({ at: user.ageConfirmedAt }).from(user).where(eq(user.id, userId)).limit(1);
        if (!u?.at) throw new AppError(403, 'onboarding_required');
        const [existing] = await tx.select({ id: profile.id }).from(profile).where(eq(profile.userId, userId)).limit(1);
        if (existing) throw new AppError(409, 'profile_exists');

        const slug = input.slug.normalize('NFKC');
        const state = await slugState(tx, slug);
        if (!state.available) {
          throw new AppError(state.reason === 'invalid' ? 422 : 409, 'slug_unavailable', {
            errors: [{ path: 'slug', message: state.reason ?? 'taken' }],
          });
        }

        const id = uuidv7();
        const now = new Date();
        const [row] = await tx
          .insert(profile)
          .values({
            id,
            userId,
            displayName: input.displayName,
            headline: input.headline ?? null,
            organization: input.organization ?? null,
            locationText: input.locationText ?? null,
            template: input.template,
            theme: { preset: TEMPLATES[input.template].defaultTheme, mode: 'auto', avatarShape: 'circle' },
            contactEmail: input.contactEmail ?? null,
            showEmail: input.showEmail,
            phoneE164: input.phoneE164 ?? null,
            showPhone: input.showPhone,
            whatsappEnabled: input.whatsappEnabled,
            status: input.publish ? 'published' : 'draft',
            publishedAt: input.publish ? now : null,
          })
          .returning();

        // PK del registro: si otra petición tomó el slug a la vez, la base lo impide.
        await tx
          .insert(slugRegistry)
          .values({ slug, profileId: id, kind: 'current', skeleton: skeleton(slug) })
          .onConflictDoNothing()
          .returning()
          .then((r) => {
            if (!r.length)
              throw new AppError(409, 'slug_unavailable', { errors: [{ path: 'slug', message: 'taken' }] });
          });

        for (let attempt = 0; ; attempt++) {
          const inserted = await tx
            .insert(shareCode)
            .values({ code: newShortCode(), profileId: id })
            .onConflictDoNothing()
            .returning();
          if (inserted.length) break;
          if (attempt > 5) throw new AppError(500, 'short_code_exhausted');
        }

        if (links.length) {
          await tx.insert(profileLink).values(
            links.map((l, i) => ({
              id: uuidv7(),
              profileId: id,
              kind: l.kind as LinkKind,
              platform: (l.platform ?? null) as Platform | null,
              label: l.label,
              description: l.description ?? null,
              url: l.url,
              position: i,
            })),
          );
        }
        await audit(tx, userId, 'profile.create', id, { published: input.publish });
        return toOwner(tx, row!);
      });
    },

    async update(userId: string, patch: UpdateProfileInput): Promise<OwnerProfile> {
      return db.transaction(async (tx) => {
        const row = await ownedRow(tx, userId);
        const merged = {
          contactEmail: patch.contactEmail !== undefined ? patch.contactEmail : row.contactEmail,
          showEmail: patch.showEmail ?? row.showEmail,
          phoneE164: patch.phoneE164 !== undefined ? patch.phoneE164 : row.phoneE164,
          showPhone: patch.showPhone ?? row.showPhone,
          whatsappEnabled: patch.whatsappEnabled ?? row.whatsappEnabled,
        };
        const errors = contactErrors(merged);
        if (errors.length) throw new AppError(422, 'validation_failed', { errors });
        if (row.status === 'suspended') throw new AppError(403, 'profile_suspended');
        const [updated] = await tx
          .update(profile)
          .set({ ...patch, updatedAt: new Date(), contentVersion: sql`${profile.contentVersion} + 1` })
          .where(eq(profile.id, row.id))
          .returning();
        if (row.status === 'published') await enqueuePurge(tx, row.id);
        await audit(tx, userId, 'profile.update', row.id, { fields: Object.keys(patch) });
        return toOwner(tx, updated!);
      });
    },

    async setPublished(userId: string, publish: boolean): Promise<OwnerProfile> {
      return db.transaction(async (tx) => {
        const row = await ownedRow(tx, userId);
        if (row.status === 'suspended') throw new AppError(403, 'profile_suspended');
        const status = publish ? 'published' : 'unpublished';
        if (row.status === status) return toOwner(tx, row);
        const [updated] = await tx
          .update(profile)
          .set({
            status,
            publishedAt: publish ? (row.publishedAt ?? new Date()) : row.publishedAt,
            updatedAt: new Date(),
            contentVersion: sql`${profile.contentVersion} + 1`,
          })
          .where(eq(profile.id, row.id))
          .returning();
        // Despublicar invalida en el origen antes de purgar: una revalidación ya devuelve 404 (ADR-0007).
        await enqueuePurge(tx, row.id);
        await audit(tx, userId, publish ? 'profile.publish' : 'profile.unpublish', row.id);
        return toOwner(tx, updated!);
      });
    },

    // ── Enlaces (P-03, docs/03 §4) ─────────────────────────────────────────
    async listLinks(userId: string): Promise<OwnerLink[]> {
      const row = await ownedRow(db, userId);
      const rows = await db
        .select()
        .from(profileLink)
        .where(eq(profileLink.profileId, row.id))
        .orderBy(asc(profileLink.position));
      return rows.map(toLink);
    },

    async addLink(userId: string, input: LinkInput): Promise<OwnerLink> {
      return db.transaction(async (tx) => {
        const row = await lockOwned(tx, userId);
        const [{ n, max }] = (await tx
          .select({ n: sql<number>`count(*)::int`, max: sql<number>`coalesce(max(${profileLink.position}), -1)::int` })
          .from(profileLink)
          .where(eq(profileLink.profileId, row.id))) as [{ n: number; max: number }];
        if (n >= L.LINKS_PER_PROFILE) throw new AppError(422, 'too_many_links');
        const { url } = await normalizeLinkUrl(tx, input.url);
        const [link] = await tx
          .insert(profileLink)
          .values({
            id: uuidv7(),
            profileId: row.id,
            kind: input.kind as LinkKind,
            platform: (input.platform ?? null) as Platform | null,
            label: input.label,
            description: input.description ?? null,
            url: url!,
            position: max + 1,
          })
          .returning();
        await touch(tx, row);
        await audit(tx, userId, 'link.create', row.id, { linkId: link!.id });
        return toLink(link!);
      });
    },

    async updateLink(userId: string, linkId: string, patch: LinkPatch): Promise<OwnerLink> {
      return db.transaction(async (tx) => {
        const row = await lockOwned(tx, userId);
        const { url } = await normalizeLinkUrl(tx, patch.url);
        const [link] = await tx
          .update(profileLink)
          .set({ ...patch, ...(url ? { url } : {}), updatedAt: new Date() })
          .where(and(eq(profileLink.id, linkId), eq(profileLink.profileId, row.id)))
          .returning();
        if (!link) throw notFound();
        await touch(tx, row);
        await audit(tx, userId, 'link.update', row.id, { linkId, fields: Object.keys(patch) });
        return toLink(link);
      });
    },

    async deleteLink(userId: string, linkId: string): Promise<void> {
      await db.transaction(async (tx) => {
        const row = await lockOwned(tx, userId);
        const gone = await tx
          .delete(profileLink)
          .where(and(eq(profileLink.id, linkId), eq(profileLink.profileId, row.id)))
          .returning({ id: profileLink.id });
        if (!gone.length) throw notFound();
        await touch(tx, row);
        await audit(tx, userId, 'link.delete', row.id, { linkId });
      });
    },

    /** Reordena con una permutación completa de los ids (la restricción de posición es diferida). */
    async reorderLinks(userId: string, ids: string[]): Promise<OwnerLink[]> {
      return db.transaction(async (tx) => {
        const row = await lockOwned(tx, userId);
        const current = await tx
          .select({ id: profileLink.id })
          .from(profileLink)
          .where(eq(profileLink.profileId, row.id));
        const known = new Set(current.map((c) => c.id));
        if (ids.length !== known.size || new Set(ids).size !== ids.length || !ids.every((id) => known.has(id))) {
          throw new AppError(422, 'order_mismatch');
        }
        for (const [position, id] of ids.entries()) {
          await tx.update(profileLink).set({ position }).where(eq(profileLink.id, id));
        }
        await touch(tx, row);
        await audit(tx, userId, 'link.reorder', row.id);
        const rows = await tx
          .select()
          .from(profileLink)
          .where(eq(profileLink.profileId, row.id))
          .orderBy(asc(profileLink.position));
        return rows.map(toLink);
      });
    },

    // ── Foto de perfil (P-04, ADR-0010) ───────────────────────────────────
    /**
     * Procesa la imagen, guarda las 3 variantes y luego, en una transacción, la asocia al perfil.
     * Si la transacción falla se borran los archivos recién subidos; el avatar anterior se borra vía outbox.
     */
    async setAvatar(userId: string, input: Uint8Array): Promise<OwnerProfile['avatar']> {
      if (!store) throw new AppError(503, 'media_not_configured');
      await ownedRow(db, userId);
      const quota = await hit(db, `avatar:${userId}`, { seconds: 86_400, max: L.AVATAR_UPLOADS_PER_DAY });
      if (!quota.allowed) throw new AppError(429, 'rate_limited', { retryAfter: quota.retryAfterSeconds });

      const processed = await processAvatar(input);
      const mediaId = uuidv7();
      const base = `${mediaPrefix}avatars/${mediaId}`;
      const keys = processed.variants.map((v) => variantKey(base, v.size));
      await Promise.all(processed.variants.map((v, i) => store.put(keys[i]!, v.body, 'image/webp')));
      try {
        return await db.transaction(async (tx) => {
          const row = await lockOwned(tx, userId);
          const big = processed.variants.find((v) => v.size === 512)!;
          await tx.insert(media).values({
            id: mediaId,
            ownerUserId: userId,
            kind: 'avatar',
            storageKey: base,
            sha256: processed.sha256,
            mime: 'image/webp',
            width: 512,
            height: 512,
            bytes: big.body.length,
          });
          await tx.update(profile).set({ avatarMediaId: mediaId }).where(eq(profile.id, row.id));
          if (row.avatarMediaId) await dropMedia(tx, row.avatarMediaId);
          await touch(tx, row);
          await audit(tx, userId, 'profile.avatar_set', row.id, { mediaId });
          return avatarUrls(processed.sha256);
        });
      } catch (err) {
        await Promise.all(keys.map((k) => store.delete(k).catch(() => {})));
        throw err;
      }
    },

    async removeAvatar(userId: string): Promise<void> {
      await db.transaction(async (tx) => {
        const row = await lockOwned(tx, userId);
        if (!row.avatarMediaId) return;
        await tx.update(profile).set({ avatarMediaId: null }).where(eq(profile.id, row.id));
        await dropMedia(tx, row.avatarMediaId);
        await touch(tx, row);
        await audit(tx, userId, 'profile.avatar_remove', row.id);
      });
    },

    async setDecoration(userId: string, slot: DecorationSlot, input: Uint8Array): Promise<string> {
      if (!store) throw new AppError(503, 'media_not_configured');
      await ownedRow(db, userId);
      const quota = await hit(db, `decoration:${userId}`, { seconds: 86_400, max: L.AVATAR_UPLOADS_PER_DAY });
      if (!quota.allowed) throw new AppError(429, 'rate_limited', { retryAfter: quota.retryAfterSeconds });
      const image = await processDecoration(input);
      const id = uuidv7(), base = `${mediaPrefix}decorations/${id}`, key = decorationKey(base);
      const column = slot === 'cover' ? 'coverMediaId' : 'backgroundMediaId';
      try {
        await store.put(key, image.body, 'image/webp');
        return await db.transaction(async (tx) => {
          const row = await lockOwned(tx, userId);
          if (row.status === 'suspended') throw new AppError(403, 'profile_suspended');
          await tx.insert(media).values({ id, ownerUserId: userId, kind: slot, storageKey: base, sha256: image.sha256, mime: 'image/webp', width: image.width, height: image.height, bytes: image.body.length });
          await tx.update(profile).set({ [column]: id }).where(eq(profile.id, row.id));
          if (row[column]) await dropMedia(tx, row[column]);
          await touch(tx, row);
          await audit(tx, userId, 'profile.decoration_set', row.id, { slot });
          return decorationUrl(image.sha256);
        });
      } catch (err) { await store.delete(key).catch(() => {}); throw err; }
    },
    async removeDecoration(userId: string, slot: DecorationSlot): Promise<void> {
      const column = slot === 'cover' ? 'coverMediaId' : 'backgroundMediaId';
      await db.transaction(async (tx) => {
        const row = await lockOwned(tx, userId);
        if (row.status === 'suspended') throw new AppError(403, 'profile_suspended');
        if (!row[column]) return;
        await tx.update(profile).set({ [column]: null }).where(eq(profile.id, row.id));
        await dropMedia(tx, row[column]);
        await touch(tx, row);
        await audit(tx, userId, 'profile.decoration_remove', row.id, { slot });
      });
    },
    async findDecorationFile(sha256: string, ownerUserId?: string): Promise<{ key: string; published: boolean; ownerUserId: string } | null> {
      const rows = await db.select({ key: media.storageKey, status: profile.status, owner: media.ownerUserId })
        .from(media).innerJoin(profile, and(eq(profile.userId, media.ownerUserId), or(eq(profile.coverMediaId, media.id), eq(profile.backgroundMediaId, media.id))))
        .where(and(eq(media.sha256, sha256), inArray(media.kind, ['cover', 'background'])));
      if (!rows.length) return null;
      const r = rows.find((v) => v.status === 'published') ?? rows.find((v) => v.owner === ownerUserId) ?? rows[0]!;
      return { key: decorationKey(r.key), published: r.status === 'published', ownerUserId: r.owner };
    },

    /**
     * Archivo de una variante por hash, para la ruta /media. `published`: lo usa un perfil publicado
     * (se sirve con caché pública); si no, solo su dueño puede verlo (vista previa del panel).
     */
    async findAvatarFile(
      sha256: string,
      size: (typeof AVATAR_SIZES)[number],
    ): Promise<{ key: string; published: boolean; ownerUserId: string } | null> {
      const rows = await db
        .select({ key: media.storageKey, status: profile.status, owner: media.ownerUserId })
        .from(media)
        .innerJoin(profile, eq(profile.avatarMediaId, media.id))
        .where(eq(media.sha256, sha256));
      if (!rows.length) return null;
      const pub = rows.find((r) => r.status === 'published');
      const r = pub ?? rows[0]!;
      return { key: variantKey(r.key, size), published: Boolean(pub), ownerUserId: r.owner };
    },

    /** Para el pase de Wallet y la vCard (fase D): la variante de 512 en bytes. */
    async readAvatar(userId: string): Promise<Uint8Array | null> {
      if (!store) return null;
      const row = await ownedRow(db, userId);
      if (!row.avatarMediaId) return null;
      const [m] = await db.select().from(media).where(eq(media.id, row.avatarMediaId)).limit(1);
      return m ? store.get(variantKey(m.storageKey, 512)) : null;
    },

    // ── Cambio de dirección (F5, ADR-0006) ────────────────────────────────
    async slugInfo(userId: string): Promise<SlugInfo> {
      const row = await ownedRow(db, userId);
      const regs = await db
        .select({ slug: slugRegistry.slug, kind: slugRegistry.kind })
        .from(slugRegistry)
        .where(eq(slugRegistry.profileId, row.id))
        .orderBy(asc(slugRegistry.createdAt));
      const changes = await slugChanges(db, row.id);
      return {
        current: regs.find((r) => r.kind === 'current')?.slug ?? '',
        previous: regs.filter((r) => r.kind === 'previous').map((r) => r.slug),
        changesLeft: Math.max(0, L.SLUG_CHANGES_PER_30_DAYS - changes.length),
      };
    },

    /**
     * El slug vigente pasa a "anterior" (redirige para siempre y nadie más puede tomarlo) y el nuevo
     * queda vigente. Volver a un slug anterior propio lo reactiva. Máximo 3 cambios cada 30 días.
     */
    async changeSlug(userId: string, rawSlug: string): Promise<OwnerProfile> {
      const slug = rawSlug.normalize('NFKC').trim().toLowerCase();
      return db.transaction(async (tx) => {
        const row = await lockOwned(tx, userId);
        const regs = await tx
          .select({ slug: slugRegistry.slug, kind: slugRegistry.kind })
          .from(slugRegistry)
          .where(eq(slugRegistry.profileId, row.id));
        const current = regs.find((r) => r.kind === 'current');
        if (current?.slug === slug) throw new AppError(422, 'slug_unchanged');

        const changes = await slugChanges(tx, row.id);
        if (changes.length >= L.SLUG_CHANGES_PER_30_DAYS) {
          const retryAfter = Math.ceil((changes[0]!.getTime() + SLUG_WINDOW_MS - Date.now()) / 1000);
          throw new AppError(429, 'slug_change_limit', { retryAfter: Math.max(1, retryAfter) });
        }

        const mine = regs.some((r) => r.kind === 'previous' && r.slug === slug);
        if (!mine) {
          const state = await slugState(tx, slug);
          if (!state.available) {
            throw new AppError(state.reason === 'invalid' ? 422 : 409, 'slug_unavailable', {
              errors: [{ path: 'slug', message: state.reason ?? 'taken' }],
            });
          }
        }

        // Primero se retira el vigente (índice único de "current" por perfil) y luego se activa el nuevo.
        if (current) {
          await tx
            .update(slugRegistry)
            .set({ kind: 'previous', retiredAt: new Date() })
            .where(eq(slugRegistry.slug, current.slug));
        }
        if (mine) {
          await tx
            .update(slugRegistry)
            .set({ kind: 'current', retiredAt: null })
            .where(and(eq(slugRegistry.slug, slug), eq(slugRegistry.profileId, row.id)));
        } else {
          const inserted = await tx
            .insert(slugRegistry)
            .values({ slug, profileId: row.id, kind: 'current', skeleton: skeleton(slug) })
            .onConflictDoNothing()
            .returning();
          if (!inserted.length) {
            throw new AppError(409, 'slug_unavailable', { errors: [{ path: 'slug', message: 'taken' }] });
          }
        }
        await touch(tx, row);
        await audit(tx, userId, 'profile.slug_change', row.id, { from: current?.slug ?? null, to: slug });
        const [fresh] = await tx.select().from(profile).where(eq(profile.id, row.id)).limit(1);
        return toOwner(tx, fresh!);
      });
    },

    /** Lectura pública por slug: una consulta para el perfil y otra para sus enlaces visibles. */
    async resolvePublicSlug(rawSlug: string): Promise<SlugResolution> {
      const slug = rawSlug.toLowerCase();
      if (checkSlugShape(slug) === 'invalid') return { kind: 'not_found' };
      const [reg] = await db
        .select({ kind: slugRegistry.kind, profileId: slugRegistry.profileId })
        .from(slugRegistry)
        .where(eq(slugRegistry.slug, slug))
        .limit(1);
      if (!reg) return { kind: 'not_found' };
      if (reg.kind === 'tombstone') return { kind: 'gone' };
      if (reg.kind === 'reserved' || !reg.profileId) return { kind: 'not_found' };
      if (reg.kind === 'previous') {
        const [cur] = await db
          .select({ slug: slugRegistry.slug })
          .from(slugRegistry)
          .where(and(eq(slugRegistry.profileId, reg.profileId), eq(slugRegistry.kind, 'current')))
          .limit(1);
        return cur ? { kind: 'redirect', to: `/${cur.slug}` } : { kind: 'not_found' };
      }
      const [row] = await db.select().from(profile).where(eq(profile.id, reg.profileId)).limit(1);
      if (!row || row.status !== 'published') return { kind: 'not_found' };
      const [code] = await db
        .select({ code: shareCode.code })
        .from(shareCode)
        .where(
          and(eq(shareCode.profileId, row.id), sql`${shareCode.variantId} IS NULL AND ${shareCode.revokedAt} IS NULL`),
        )
        .limit(1);
      const links = await db
        .select()
        .from(profileLink)
        .where(and(eq(profileLink.profileId, row.id), eq(profileLink.visible, true)))
        .orderBy(asc(profileLink.position));
      const view: PublicProfile = {
        id: row.id,
        slug,
        shortCode: code?.code ?? '',
        displayName: row.displayName,
        headline: row.headline,
        bio: row.bio,
        organization: row.organization,
        locationText: row.locationText,
        avatar: await avatarSha(db, row.avatarMediaId).then((sha) => (sha ? avatarImage(sha) : null)),
        cover: await avatarSha(db, row.coverMediaId).then((sha) => sha ? decorationUrl(sha) : null),
        backgroundImage: await avatarSha(db, row.backgroundMediaId).then((sha) => sha ? decorationUrl(sha) : null),
        template: row.template as TemplateId,
        theme: row.theme as ProfileTheme,
        indexable: row.indexable,
        acceptsContacts: row.acceptsContacts,
        // Solo lo visible llega a la página (ADR-0007): lo oculto ni siquiera se carga en la vista.
        email: row.showEmail ? row.contactEmail : null,
        phoneE164: row.showPhone || row.whatsappEnabled ? row.phoneE164 : null,
        showPhone: row.showPhone,
        whatsapp: row.whatsappEnabled,
        links: links.map((l) => ({
          id: l.id,
          kind: l.kind,
          platform: (l.platform ?? null) as Platform | null,
          label: l.label,
          description: l.description,
          url: l.url,
        })),
        isSample: false,
      };
      return { kind: 'profile', profile: view };
    },

    async resolveCode(code: string): Promise<SlugResolution> {
      const [c] = await db
        .select({ profileId: shareCode.profileId, revokedAt: shareCode.revokedAt })
        .from(shareCode)
        .where(eq(shareCode.code, code))
        .limit(1);
      if (!c) return { kind: 'not_found' };
      if (!c.profileId || c.revokedAt) return { kind: 'gone' };
      const [row] = await db
        .select({ status: profile.status, slug: slugRegistry.slug })
        .from(profile)
        .innerJoin(slugRegistry, and(eq(slugRegistry.profileId, profile.id), eq(slugRegistry.kind, 'current')))
        .where(eq(profile.id, c.profileId))
        .limit(1);
      if (!row || row.status !== 'published') return { kind: 'not_found' };
      return { kind: 'redirect', to: `/${row.slug}` };
    },
  };
}

export type ProfileService = ReturnType<typeof createProfileService>;

/** El slug está entre las rutas del sistema (no se consulta la base). */
export function isSystemSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug);
}
