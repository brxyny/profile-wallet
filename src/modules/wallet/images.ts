// Imágenes de los pases. El icono y el logo son siempre los de la plataforma (docs/06 §5: no se aceptan logos de usuario).
// La foto sale del avatar ya procesado (sin metadatos) y respeta la forma elegida en Apariencia.
import sharp from 'sharp';
import type { AvatarShape } from '../profiles/catalog.ts';

// Símbolo de la marca provisional (tarjeta con esquina doblada), el mismo del Wordmark.
const symbol = (card: string, fold: string, lines: string) => `
  <path d="M3 3h20l6 6v12H3z" fill="${card}"/>
  <path d="M23 3v6h6z" fill="${fold}" opacity=".85"/>
  <rect x="7" y="13" width="10" height="2.2" rx="1.1" fill="${lines}"/>
  <rect x="7" y="17" width="6" height="2.2" rx="1.1" fill="${lines}" opacity=".7"/>`;

const png = (svg: string, w: number, h: number) =>
  sharp(Buffer.from(svg))
    .resize(w, h)
    .png({ compressionLevel: 9 })
    .toBuffer()
    .then((b) => new Uint8Array(b));

let brandCache: Promise<Record<string, Uint8Array>> | null = null;

/** icon.png (notificaciones y lista) y logo.png (esquina del pase), en 1x, 2x y 3x. */
export function brandImages(): Promise<Record<string, Uint8Array>> {
  brandCache ??= (async () => {
    // Icono: símbolo de color sobre fondo claro, cuadrado.
    const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#faf7f2"/><g transform="translate(0 4)">${symbol('#a9432a', '#24211d', '#ffffff')}</g></svg>`;
    // Logo: símbolo blanco con transparencia, sobre el color del tema.
    const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 24">${symbol('#ffffff', '#ffffff', '#00000055')}</svg>`;
    const out: Record<string, Uint8Array> = {};
    for (const [scale, suffix] of [
      [1, ''],
      [2, '@2x'],
      [3, '@3x'],
    ] as const) {
      out[`icon${suffix}.png`] = await png(icon, 29 * scale, 29 * scale);
      out[`logo${suffix}.png`] = await png(logo, 40 * scale, 30 * scale);
    }
    return out;
  })();
  return brandCache;
}

/** Recorta la foto con la forma del avatar (círculo, redondeada o cuadrada), con fondo transparente. */
async function shaped(photo: Uint8Array, size: number, shape: AvatarShape): Promise<Uint8Array> {
  const base = sharp(photo).resize(size, size, { fit: 'cover' });
  if (shape === 'square') return new Uint8Array(await base.png().toBuffer());
  const r = shape === 'circle' ? size / 2 : size * 0.22;
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" ry="${r}"/></svg>`,
  );
  return new Uint8Array(
    await base
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toBuffer(),
  );
}

/** thumbnail.png del pase genérico de Apple: 90 pt (1x, 2x, 3x). */
export async function appleThumbnails(photo: Uint8Array, shape: AvatarShape): Promise<Record<string, Uint8Array>> {
  return {
    'thumbnail.png': await shaped(photo, 90, shape),
    'thumbnail@2x.png': await shaped(photo, 180, shape),
    'thumbnail@3x.png': await shaped(photo, 270, shape),
  };
}

/** JPEG para la imagen privada de Google (la documentación no fija formato; su ejemplo usa JPEG). */
export async function googlePhoto(photo: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await sharp(photo).resize(512, 512, { fit: 'cover' }).jpeg({ quality: 88 }).toBuffer());
}
