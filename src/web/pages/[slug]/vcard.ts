// vCard del perfil (P-05). Mismas reglas de caché que el perfil (ADR-0007).
import type { APIRoute } from 'astro';
import { buildVCard } from '../../../modules/share/vcard.ts';
import { config } from '../../../platform/config.ts';
import { MISSING_CACHE, PROFILE_CACHE, resolveSlug } from '../../lib/public-profile.ts';

export const GET: APIRoute = async ({ params, locals }) => {
  const res = await resolveSlug(params.slug ?? '', locals);
  if (res.kind !== 'profile') {
    return new Response(null, { status: res.kind === 'gone' ? 410 : 404, headers: { 'cache-control': MISSING_CACHE } });
  }
  const p = res.profile;
  return new Response(buildVCard(p, `${config().publicBaseUrl}/${p.slug}`), {
    headers: {
      'content-type': 'text/vcard; charset=utf-8',
      'content-disposition': `attachment; filename="${p.slug}.vcf"`,
      'cache-control': PROFILE_CACHE,
      'cache-tag': `p-${p.id}`,
    },
  });
};
