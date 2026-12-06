import type { AppConfig } from './config.ts';
import { AppError } from './errors.ts';

export async function verifyContactTurnstile(cfg: AppConfig, token: string | undefined): Promise<void> {
  if (!cfg.auth.turnstile) {
    if (cfg.env === 'production') throw new AppError(503, 'captcha_unavailable');
    return;
  }
  if (!token) throw new AppError(422, 'captcha_required');
  let result: { success?: boolean; hostname?: string; action?: string };
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: cfg.auth.turnstile.secretKey, response: token }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error('captcha unavailable');
    result = await r.json() as typeof result;
  } catch {
    throw new AppError(503, 'captcha_unavailable');
  }
  if (!result.success || result.hostname !== new URL(cfg.publicBaseUrl).hostname || result.action !== 'contact_exchange') {
    throw new AppError(422, 'captcha_invalid');
  }
}
