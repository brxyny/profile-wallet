import { and, desc, eq, gte, isNull, or } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { z } from 'zod';
import { type Db, schema } from '../../platform/db/index.ts';
import { AppError, notFound } from '../../platform/errors.ts';
import { PRIVACY_VERSION } from '../legal.ts';
import type { Contact, ContactStatus } from './types.ts';

const { contactExchange: c, profile, shareCode, user } = schema;
const cleanText = (max: number) => z.string().trim().max(max).refine((v) => !v.includes('\u0000'));
const optionalText = (max: number) => cleanText(max).optional().nullable().transform((v) => v || null);
const email = optionalText(254).pipe(z.email().nullable()).transform((v) => v?.toLowerCase() ?? null);
const phone = optionalText(30).transform((v) => v?.replace(/[\s()-]/g, '') ?? null).pipe(z.string().regex(/^\+[1-9]\d{6,14}$/).nullable());
export const exchangeSchema = z.object({
  name: cleanText(80).refine((v) => v.length > 0),
  email,
  phoneE164: phone,
  organization: optionalText(80),
  headline: optionalText(80),
  message: optionalText(500),
  consent: z.literal(true),
  consentVersion: z.literal(PRIVACY_VERSION),
  turnstileToken: z.string().max(2048).optional(),
  useAccount: z.boolean().default(false),
}).refine((v) => Boolean(v.email || v.phoneE164), { path: ['email'], message: 'contact_required' });
export const contactPatch = z.object({ status: z.enum(['new','read','archived']).optional(), privateNote: cleanText(500).nullable().transform((v) => v || null).optional() })
  .refine((v) => v.status !== undefined || v.privateNote !== undefined);
type Exchange = z.output<typeof exchangeSchema>;

function view(row: typeof c.$inferSelect): Contact {
  return { id: row.id, name: row.name, email: row.email, phoneE164: row.phoneE164, organization: row.organization,
    headline: row.headline, message: row.message, privateNote: row.privateNote, status: row.status,
    receivedAt: row.receivedAt.toISOString(), verified: row.senderVerified && Boolean(row.senderUserId),
    senderDeleted: row.senderVerified && !row.senderUserId, senderProfileCode: null };
}

export function contactsService(db: Db) {
  async function owner(userId: string) {
    const [p] = await db.select({ id: profile.id }).from(profile).where(eq(profile.userId, userId));
    if (!p) throw notFound();
    return p.id;
  }
  return {
    async receive(code: string, input: Exchange, senderId: string | null) {
      if (!/^[a-hj-km-np-z2-9]{8}$/.test(code)) throw notFound();
      try { await db.transaction(async (tx) => {
        const [recipient] = await tx.select({ id: profile.id, userId: profile.userId }).from(profile)
          .innerJoin(shareCode, eq(shareCode.profileId, profile.id))
          .where(and(eq(shareCode.code, code), isNull(shareCode.revokedAt), isNull(shareCode.variantId), eq(profile.status, 'published'), eq(profile.acceptsContacts, true)))
          .for('update', { of: profile });
        if (!recipient) throw notFound();
        if (senderId === recipient.userId) throw new AppError(422, 'self_contact');
        // Serializado por receptor: un reintento del mismo contacto en 24 h no genera duplicados.
        const [duplicate] = await tx.select({ id: c.id }).from(c).where(and(eq(c.recipientProfileId, recipient.id),
          gte(c.receivedAt, new Date(Date.now() - 86400000)), or(input.email ? eq(c.email, input.email) : undefined, input.phoneE164 ? eq(c.phoneE164, input.phoneE164) : undefined))).limit(1);
        if (duplicate) return;
        const [sender] = input.useAccount && senderId ? await tx.select({ id: user.id, email: user.email, verified: user.emailVerified, status: user.status }).from(user).where(eq(user.id, senderId)) : [];
        const verified = Boolean(sender && sender.status === 'active' && sender.verified && input.email === sender.email.toLowerCase());
        await tx.insert(c).values({ id: uuidv7(), recipientProfileId: recipient.id, senderUserId: verified ? sender!.id : null,
          senderVerified: verified, name: input.name, email: input.email, phoneE164: input.phoneE164, organization: input.organization,
          headline: input.headline, message: input.message, consentVersion: input.consentVersion });
      }); } catch (err) {
        // Los errores del driver pueden contener valores de la consulta. No llegan a los logs HTTP.
        if (err instanceof AppError) throw err;
        throw new AppError(503, 'contacts_unavailable');
      }
    },
    async list(userId: string) {
      return (await db.select().from(c).where(eq(c.recipientProfileId, await owner(userId))).orderBy(desc(c.receivedAt), desc(c.id))).map(view);
    },
    async get(userId: string, id: string) {
      const [row] = await db.select().from(c).where(and(eq(c.recipientProfileId, await owner(userId)), eq(c.id, id)));
      if (!row) throw notFound();
      return view(row);
    },
    async update(userId: string, id: string, input: { status?: ContactStatus; privateNote?: string | null }) {
      const recipientId = await owner(userId);
      let row: typeof c.$inferSelect | undefined;
      try { [row] = await db.update(c).set(input).where(and(eq(c.recipientProfileId, recipientId), eq(c.id, id))).returning(); }
      catch { throw new AppError(503, 'contacts_unavailable'); }
      if (!row) throw notFound();
      return view(row);
    },
    async remove(userId: string, id: string) {
      const [row] = await db.delete(c).where(and(eq(c.recipientProfileId, await owner(userId)), eq(c.id, id))).returning({ id: c.id });
      if (!row) throw notFound();
    },
  };
}
