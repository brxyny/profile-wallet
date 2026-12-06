// Esquemas Zod de la API de perfiles (docs/03 §3). Los límites salen de platform/limits.
import { z } from 'zod';
import { limits } from '../../platform/limits.ts';
import { LINK_KINDS, PLATFORMS, TEMPLATE_IDS, THEME_PRESETS } from './catalog.ts';

const L = limits();
const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const themeSchema = z.object({
  preset: z.enum(THEME_PRESETS),
  mode: z.enum(['auto', 'light', 'dark']),
  avatarShape: z.enum(['circle', 'rounded', 'square']),
});

export const linkInputSchema = z.object({
  kind: z.enum(LINK_KINDS),
  platform: z.enum(PLATFORMS).nullable().optional(),
  label: z.string().trim().min(1).max(L.LINK_LABEL_MAX),
  url: z.string().trim().min(1).max(L.URL_MAX),
  description: opt(L.LINK_DESCRIPTION_MAX),
});

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^\+[1-9]\d{6,14}$/, 'phone_invalid'))
  .nullable()
  .optional();

const email = z.email().max(254).nullable().optional();

/** Alta desde el onboarding: además de lo que pide el contrato, acepta los primeros enlaces y el contacto. */
export const createProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(L.DISPLAY_NAME_MAX),
  slug: z.string().trim().toLowerCase(),
  headline: opt(L.HEADLINE_MAX),
  organization: opt(L.ORGANIZATION_MAX),
  locationText: opt(L.LOCATION_MAX),
  template: z.enum(TEMPLATE_IDS).default('general'),
  contactEmail: email,
  showEmail: z.boolean().default(false),
  phoneE164: phone,
  showPhone: z.boolean().default(false),
  whatsappEnabled: z.boolean().default(false),
  links: z.array(linkInputSchema).max(3).default([]),
  publish: z.boolean().default(false),
});

export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(L.DISPLAY_NAME_MAX),
    headline: opt(L.HEADLINE_MAX),
    bio: opt(L.BIO_MAX),
    organization: opt(L.ORGANIZATION_MAX),
    locationText: opt(L.LOCATION_MAX),
    template: z.enum(TEMPLATE_IDS),
    theme: themeSchema,
    contactEmail: email,
    showEmail: z.boolean(),
    phoneE164: phone,
    showPhone: z.boolean(),
    whatsappEnabled: z.boolean(),
    acceptsContacts: z.boolean(),
    indexable: z.boolean(),
  })
  .partial()
  .strict();

/** PATCH de un enlace: parcial y además `visible`. */
export const linkPatchSchema = linkInputSchema.extend({ visible: z.boolean() }).partial().strict();

export const linkOrderSchema = z.object({ ids: z.array(z.uuid()).max(L.LINKS_PER_PROFILE) });

export const slugChangeSchema = z.object({ slug: z.string().trim().min(1).max(64) });

export const onboardingSchema = z.object({
  ageConfirmed: z.literal(true),
  termsVersion: z.string().min(1).max(20),
  privacyVersion: z.string().min(1).max(20),
});

export type CreateProfileInput = z.infer<typeof createProfileSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type LinkInput = z.infer<typeof linkInputSchema>;
export type LinkPatch = z.infer<typeof linkPatchSchema>;
