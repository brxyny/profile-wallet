import type { LinkKind, Platform, ProfileTheme, TemplateId } from './catalog.ts';

export type ProfileStatus = 'draft' | 'published' | 'suspended';

export type PublicLink = {
  id: string;
  kind: LinkKind;
  platform: Platform | null;
  label: string;
  description: string | null;
  url: string;
};

/**
 * Vista pública del perfil: lo único que llega a `/{slug}`. Nunca incluye datos ocultos
 * (correo o teléfono con su interruptor apagado no se cargan siquiera).
 */
export type PublicProfile = {
  id: string;
  slug: string;
  shortCode: string;
  displayName: string;
  headline: string | null;
  bio: string | null;
  organization: string | null;
  locationText: string | null;
  avatar: { src: string; srcset: string } | null;
  cover?: string | null;
  backgroundImage?: string | null;
  template: TemplateId;
  theme: ProfileTheme;
  indexable: boolean;
  acceptsContacts: boolean;
  email: string | null;
  phoneE164: string | null;
  /** Mostrar el botón de llamar (si falta, se muestra cuando hay teléfono). WhatsApp puede ir sin llamada. */
  showPhone?: boolean;
  whatsapp: boolean;
  links: PublicLink[];
  /** Solo en modo maqueta: marca visible de "perfil de ejemplo". */
  isSample: boolean;
};

/** Resultado de resolver un slug (ADR-0006). */
export type SlugResolution =
  | { kind: 'profile'; profile: PublicProfile }
  | { kind: 'redirect'; to: string }
  | { kind: 'gone' }
  | { kind: 'not_found' };
