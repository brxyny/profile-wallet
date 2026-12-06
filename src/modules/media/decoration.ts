import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { AppError } from '../../platform/errors.ts';
import { AVATAR_MAX_BYTES, sniffImage } from './avatar.ts';

export const DECORATION_SLOTS = ['cover', 'background'] as const;
export type DecorationSlot = (typeof DECORATION_SLOTS)[number];
export const DECORATION_SIZE = 1200;
export const decorationUrl = (sha: string) => `/media/${sha}-${DECORATION_SIZE}.webp`;
export const decorationKey = (base: string) => `${base}-${DECORATION_SIZE}.webp`;

export async function processDecoration(input: Uint8Array) {
  if (input.length > AVATAR_MAX_BYTES) throw new AppError(413, 'image_too_large');
  const format = sniffImage(input);
  if (!format) throw new AppError(422, 'unsupported_image');
  try {
    const image = sharp(input, { limitInputPixels: 40_000_000, failOn: 'error', animated: false });
    const meta = await image.metadata();
    if (meta.format !== format || (meta.pages ?? 1) > 1 || !meta.width || !meta.height)
      throw new Error('invalid image');
    const { data, info } = await image
      .rotate()
      .resize(DECORATION_SIZE, DECORATION_SIZE, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    return {
      sha256: createHash('sha256').update(data).digest('hex'),
      body: new Uint8Array(data),
      width: info.width,
      height: info.height,
    };
  } catch {
    throw new AppError(422, 'unsupported_image');
  }
}
