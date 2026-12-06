// Del perfil del dueño (con datos privados) a la vista pública: solo lo que su dueño hizo visible.
// La usan las vistas previas del panel y los pases Wallet.
import type { OwnerLink, OwnerProfile } from './service.ts';
import type { PublicProfile } from './types.ts';

/** Vista pública del perfil del dueño (para vistas previas como el pase), con solo lo visible. */
export function asPublic(p: OwnerProfile, links: OwnerLink[] = []): PublicProfile {
  return {
    id: p.id,
    slug: p.slug,
    shortCode: p.shortCode,
    displayName: p.displayName,
    headline: p.headline,
    bio: p.bio,
    organization: p.organization,
    locationText: p.locationText,
    avatar: p.avatar
      ? { src: p.avatar.url256, srcset: `${p.avatar.url128} 128w, ${p.avatar.url256} 256w, ${p.avatar.url512} 512w` }
      : null,
    cover: p.cover,
    backgroundImage: p.backgroundImage,
    template: p.template,
    theme: p.theme,
    indexable: p.indexable,
    acceptsContacts: p.acceptsContacts,
    email: p.contact.showEmail ? p.contact.email : null,
    phoneE164: p.contact.showPhone || p.contact.whatsappEnabled ? p.contact.phoneE164 : null,
    showPhone: p.contact.showPhone,
    whatsapp: p.contact.whatsappEnabled,
    links: links.filter((l) => l.visible),
    isSample: false,
  };
}
