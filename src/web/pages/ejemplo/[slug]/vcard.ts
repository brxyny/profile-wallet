import type { APIRoute } from 'astro';
import { buildVCard } from '../../../../modules/share/vcard.ts';
import { config } from '../../../../platform/config.ts';
import { t } from '../../../../platform/i18n.ts';
import { exampleProfile, exampleUrl } from '../../../lib/example-profile.ts';
import { MISSING_CACHE, PROFILE_CACHE } from '../../../lib/public-profile.ts';

export const GET: APIRoute = ({ params }) => {
  const p = exampleProfile(params.slug ?? '');
  if (!p) return new Response(null, { status: 404, headers: { 'cache-control': MISSING_CACHE } });
  const sample = { ...p, displayName: `${p.displayName} (${t('landing.cardDemo')})` };
  return new Response(buildVCard(sample, exampleUrl(config(), p.slug)), {
    headers: {
      'content-type': 'text/vcard; charset=utf-8',
      'content-disposition': `attachment; filename="ejemplo-${p.slug}.vcf"`,
      'cache-control': PROFILE_CACHE,
    },
  });
};
