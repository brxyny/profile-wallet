// Cliente de Google Wallet (docs/06 §4) con HTTPS directo y JWT firmados con la cuenta de servicio propia del proyecto.
// - Token OAuth: aserción JWT (RS256) → https://oauth2.googleapis.com/token, ámbito wallet_object.issuer.
// - Foto: imagen privada (uploadPrivateImage → privateImageId), válida para UN solo objeto.
// - Guardado: JWT "savetowallet" con solo el id del objeto (skinny), firmado con la misma cuenta.
import { readFile } from 'node:fs/promises';
import { importPKCS8, SignJWT } from 'jose';
import { t } from '../../platform/i18n.ts';
import type { PassModel } from './model.ts';

const API = 'https://walletobjects.googleapis.com/walletobjects/v1';
const UPLOAD = 'https://walletobjects.googleapis.com/upload/walletobjects/v1';
const SCOPE = 'https://www.googleapis.com/auth/wallet_object.issuer';
const LANG = 'es-419';
export const CLASS_SUFFIX = 'profile_card_v1';

type ServiceAccount = { client_email: string; private_key: string; token_uri: string };

const text = (value: string) => ({ defaultValue: { language: LANG, value } });

export class GoogleWalletError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export class GoogleWallet {
  readonly issuerId: string;
  readonly #sa: ServiceAccount;
  readonly #key: Promise<CryptoKey>;
  #token: { value: string; exp: number } | null = null;

  constructor(issuerId: string, sa: ServiceAccount) {
    this.issuerId = issuerId;
    this.#sa = sa;
    this.#key = importPKCS8(sa.private_key, 'RS256');
  }

  get serviceAccountEmail() {
    return this.#sa.client_email;
  }

  async #accessToken(): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    if (this.#token && this.#token.exp - 60 > now) return this.#token.value;
    const assertion = await new SignJWT({ scope: SCOPE })
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
      .setIssuer(this.#sa.client_email)
      .setAudience(this.#sa.token_uri)
      .setIssuedAt(now)
      .setExpirationTime(now + 3600)
      .sign(await this.#key);
    const res = await fetch(this.#sa.token_uri, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    });
    if (!res.ok) throw new GoogleWalletError(res.status, `token ${res.status}`);
    const body = (await res.json()) as { access_token: string; expires_in: number };
    this.#token = { value: body.access_token, exp: now + body.expires_in };
    return body.access_token;
  }

  async #call(method: string, url: string, body?: unknown, contentType = 'application/json') {
    const res = await fetch(url, {
      method,
      headers: { authorization: `Bearer ${await this.#accessToken()}`, 'content-type': contentType },
      body:
        body === undefined
          ? undefined
          : body instanceof Uint8Array
            ? (body as Uint8Array<ArrayBuffer>)
            : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: res.status, data };
  }

  /** Diagnóstico de solo lectura: ¿la cuenta obtiene token y la clase ya existe? (200 existe, 404 no). */
  async classStatus(): Promise<number> {
    return (await this.#call('GET', `${API}/genericClass/${this.issuerId}.${CLASS_SUFFIX}`)).status;
  }

  /** Crea la clase si no existe; si existe, la reemplaza con el diseño vigente. */
  async ensureClass(): Promise<void> {
    const id = `${this.issuerId}.${CLASS_SUFFIX}`;
    const cls = genericClass(id);
    const got = await this.#call('GET', `${API}/genericClass/${id}`);
    const res =
      got.status === 404
        ? await this.#call('POST', `${API}/genericClass`, cls)
        : await this.#call('PUT', `${API}/genericClass/${id}`, cls);
    if (res.status >= 300) throw new GoogleWalletError(res.status, `class ${res.status} ${errText(res.data)}`);
  }

  /** Sube la foto como imagen privada y devuelve su id (sirve para un único objeto). */
  async uploadPrivateImage(jpeg: Uint8Array): Promise<string> {
    const res = await this.#call(
      'POST',
      `${UPLOAD}/privateContent/${this.issuerId}/uploadPrivateImage`,
      jpeg,
      'image/jpeg',
    );
    const id = res.data.privateImageId;
    if (res.status >= 300 || typeof id !== 'string') {
      throw new GoogleWalletError(res.status, `private image ${res.status} ${errText(res.data)}`);
    }
    return id;
  }

  /** Inserta o reemplaza el objeto del pase. */
  async upsertObject(object: Record<string, unknown>): Promise<void> {
    const id = object.id as string;
    let res = await this.#call('POST', `${API}/genericObject`, object);
    if (res.status === 409) res = await this.#call('PUT', `${API}/genericObject/${id}`, object);
    if (res.status >= 300) throw new GoogleWalletError(res.status, `object ${res.status} ${errText(res.data)}`);
  }

  /** Enlace "Guardar en Google Wallet" con un JWT que solo lleva el id del objeto. */
  async saveUrl(objectId: string, origins: string[]): Promise<string> {
    const jwt = await new SignJWT({
      typ: 'savetowallet',
      origins,
      payload: { genericObjects: [{ id: objectId }] },
    })
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
      .setIssuer(this.#sa.client_email)
      .setAudience('google')
      .setIssuedAt()
      .sign(await this.#key);
    return `https://pay.google.com/gp/v/save/${jwt}`;
  }
}

function errText(data: Record<string, unknown>): string {
  const e = data.error as { message?: string } | undefined;
  return e?.message ? e.message.slice(0, 300) : '';
}

/**
 * Clase única para todas las tarjetas. Fila del frente: organización a la izquierda y foto a la derecha
 * (si un objeto no tiene alguno de los dos, ese lado queda vacío).
 */
export function genericClass(id: string) {
  return {
    id,
    classTemplateInfo: {
      cardTemplateOverride: {
        cardRowTemplateInfos: [
          {
            twoItems: {
              startItem: { firstValue: { fields: [{ fieldPath: "object.textModulesData['org']" }] } },
              endItem: { firstValue: { fields: [{ fieldPath: "object.imageModulesData['photo']" }] } },
            },
          },
        ],
      },
    },
  };
}

export function genericObject(
  model: PassModel,
  ids: { issuerId: string; objectSuffix: string },
  opts: { privateImageId: string | null; profileUrl: string; displayName: string; preview: boolean },
): Record<string, unknown> {
  const org = model.google.textModules.find((m) => m.key === 'org');
  return {
    id: `${ids.issuerId}.${ids.objectSuffix}`,
    classId: `${ids.issuerId}.${CLASS_SUFFIX}`,
    state: model.google.state,
    cardTitle: text(
      opts.preview ? `${model.google.cardTitle} · ${t('wallet.pass.previewBadge')}` : model.google.cardTitle,
    ),
    header: text(model.google.header),
    ...(model.google.subheader ? { subheader: text(model.google.subheader) } : {}),
    hexBackgroundColor: model.colors.bg,
    ...(model.revoked ? {} : { barcode: { type: 'QR_CODE', value: model.qrMessage, alternateText: model.qrAltText } }),
    textModulesData: [
      ...(org ? [{ id: 'org', header: org.label, body: org.value }] : []),
      { id: 'notice', header: t('wallet.pass.labels.notice'), body: t('wallet.pass.notice', { app: model.appName }) },
    ],
    ...(opts.privateImageId && !model.revoked
      ? {
          imageModulesData: [
            {
              id: 'photo',
              mainImage: {
                privateImageId: opts.privateImageId,
                contentDescription: text(t('wallet.pass.photoAlt', { name: opts.displayName })),
              },
            },
          ],
        }
      : {}),
    // Google solo acepta enlaces que pueda abrir: en local (http) se omite.
    ...(opts.profileUrl.startsWith('https://') && !model.revoked
      ? {
          linksModuleData: {
            uris: [{ id: 'profile', uri: opts.profileUrl, description: t('wallet.pass.labels.profile') }],
          },
        }
      : {}),
  };
}

export async function loadGoogleWallet(cfg: {
  issuerId: string;
  serviceAccountFile: string;
}): Promise<GoogleWallet | null> {
  if (!cfg.issuerId || !cfg.serviceAccountFile) return null;
  let sa: ServiceAccount;
  try {
    sa = JSON.parse(await readFile(cfg.serviceAccountFile, 'utf8')) as ServiceAccount;
  } catch {
    return null;
  }
  if (!sa.client_email || !sa.private_key?.startsWith('-----BEGIN PRIVATE KEY-----')) return null;
  return new GoogleWallet(cfg.issuerId, { ...sa, token_uri: sa.token_uri || 'https://oauth2.googleapis.com/token' });
}
