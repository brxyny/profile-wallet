// Procesado de la foto de perfil (ADR-0010). Puro respecto del almacenamiento: entra un archivo, salen 3 WebP.
// - Se valida por magic bytes (JPEG, PNG o WebP), no por la extensión ni el Content-Type del cliente.
// - Límite de píxeles contra "decompression bombs"; se rechazan las imágenes animadas.
// - sharp no copia metadatos a la salida salvo que se pida: se descartan EXIF, GPS y perfiles. No se guarda el original.
import { createHash } from 'node:crypto';
import sharp, { type Metadata } from 'sharp';
import { AppError } from '../../platform/errors.ts';

export const AVATAR_SIZES = [128, 256, 512] as const;
export type AvatarSize = (typeof AVATAR_SIZES)[number];
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;

export type ProcessedAvatar = {
  /** sha256 del WebP de 512 px: identifica el contenido y va en la URL. */
  sha256: string;
  variants: { size: AvatarSize; body: Uint8Array }[];
};

export function sniffImage(b: Uint8Array): 'jpeg' | 'png' | 'webp' | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  return null;
}

const unsupported = () => new AppError(422, 'unsupported_image');

export async function processAvatar(input: Uint8Array): Promise<ProcessedAvatar> {
  if (input.length > AVATAR_MAX_BYTES) throw new AppError(413, 'image_too_large');
  const format = sniffImage(input);
  if (!format) throw unsupported();

  const base = sharp(input, { limitInputPixels: MAX_PIXELS, failOn: 'error', animated: false });
  let meta: Metadata;
  try {
    meta = await base.metadata();
  } catch {
    throw unsupported();
  }
  if (meta.format !== format || (meta.pages ?? 1) > 1 || !meta.width || !meta.height) throw unsupported();

  try {
    const variants = await Promise.all(
      AVATAR_SIZES.map(async (size) => {
        const body = await base
          .clone()
          .rotate() // respeta la orientación EXIF antes de descartarla
          .resize(size, size, { fit: 'cover', position: 'attention' })
          .webp({ quality: 82, effort: 4 })
          .toBuffer();
        return { size, body: new Uint8Array(body) };
      }),
    );
    const big = variants.find((v) => v.size === 512)!;
    return { sha256: createHash('sha256').update(big.body).digest('hex'), variants };
  } catch {
    throw unsupported();
  }
}

/** Clave de almacenamiento de una variante. `base` = `{prefijo}avatars/{mediaId}`. */
export function variantKey(base: string, size: AvatarSize): string {
  return `${base}-${size}.webp`;
}

/** URL pública (inmutable: el contenido nuevo cambia el hash). */
export function avatarUrl(sha256: string, size: AvatarSize): string {
  return `/media/${sha256}-${size}.webp`;
}

export function avatarUrls(sha256: string) {
  return { url128: avatarUrl(sha256, 128), url256: avatarUrl(sha256, 256), url512: avatarUrl(sha256, 512) };
}
