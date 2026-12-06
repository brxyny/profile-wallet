// QR del perfil (P-05): siempre codifica el código corto, no el slug (CA-03).
import type { APIRoute } from 'astro';
import { printableQr, qrSvg, shortUrl } from '../../../modules/share/qr.ts';
import { config, isShortDomainConfirmed } from '../../../platform/config.ts';
import { t } from '../../../platform/i18n.ts';
import { MISSING_CACHE, PROFILE_CACHE, resolveSlug } from '../../lib/public-profile.ts';

export const GET: APIRoute = async ({ params, locals }) => {
  const res = await resolveSlug(params.slug ?? '', locals);
  if (res.kind !== 'profile') {
    return new Response(null, { status: res.kind === 'gone' ? 410 : 404, headers: { 'cache-control': MISSING_CACHE } });
  }
  const cfg = config();
  const raw = await qrSvg(shortUrl(cfg.shortBaseUrl, res.profile.shortCode));
  // Descargable e imprimible; con la banda "vista previa" mientras el dominio corto no esté confirmado (ADR-0012).
  const svg = printableQr(raw, isShortDomainConfirmed(cfg) ? undefined : t('common.qrPreviewBand'));
  return new Response(svg, {
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'cache-control': PROFILE_CACHE,
      'cache-tag': `p-${res.profile.id}`,
    },
  });
};
