// QR del código corto (CA-03): siempre codifica SHORT_BASE_URL/c/{code}, nunca el slug (que puede cambiar).
import QRCode from 'qrcode';

export function shortUrl(shortBaseUrl: string, code: string): string {
  return `${shortBaseUrl}/c/${code}`;
}

/** SVG con módulos en `currentColor`, sin fondo, para que el contenedor decida colores y margen. */
export async function qrSvg(text: string): Promise<string> {
  const svg = await QRCode.toString(text, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 0,
    color: { dark: '#000000', light: '#0000' },
  });
  return svg.replace('stroke="#000000"', 'stroke="currentColor"').replace(/<svg /, '<svg role="img" ');
}

/**
 * QR imprimible para descargar: fondo blanco, margen de 4 módulos (zona de silencio) y, mientras el dominio corto no
 * esté confirmado (ADR-0012), una banda inferior con `previewLabel` para que nadie imprima un QR provisional.
 * Recibe el SVG de `qrSvg` (o uno equivalente de la librería con margin 0).
 */
export function printableQr(svg: string, previewLabel?: string): string {
  const n = Number(/viewBox="0 0 (\d+) \d+"/.exec(svg)?.[1] ?? 0);
  const path = /<path[^>]*\sd="([^"]+)"/.exec(svg)?.[1] ?? '';
  const pad = 4;
  const size = n + pad * 2;
  const band = previewLabel ? 6 : 0;
  const label = (previewLabel ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size + band}" width="${size * 16}" height="${(size + band) * 16}" shape-rendering="crispEdges">`,
    `<rect width="${size}" height="${size + band}" fill="#fff"/>`,
    `<path transform="translate(${pad} ${pad})" stroke="#000" d="${path}"/>`,
    previewLabel
      ? `<rect y="${size}" width="${size}" height="${band}" fill="#b3261e"/><text x="${size / 2}" y="${size + band / 2}" fill="#fff" font-family="Arial, sans-serif" font-weight="700" font-size="2.2" text-anchor="middle" dominant-baseline="central">${label}</text>`
      : '',
    '</svg>',
  ].join('');
}
