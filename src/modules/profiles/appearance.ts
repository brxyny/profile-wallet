import {
  PROFILE_BACKGROUNDS,
  PROFILE_CARDS,
  PROFILE_CORNERS,
  PROFILE_FONTS,
  PROFILE_LAYOUTS,
  PROFILE_LINK_STYLES,
  PROFILE_ICONS,
  type ProfileTheme,
} from './catalog.ts';
import { parseProfileCss } from './custom-css.ts';

const HEX = /^#[0-9a-f]{6}$/i;
const valid = (v: string | undefined): v is string => typeof v === 'string' && HEX.test(v);
const rgb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, b: string, ratio: number) =>
  `#${rgb(a)
    .map((x, i) =>
      Math.round(x * (1 - ratio) + rgb(b)[i]! * ratio)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
function luminance(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
export function colorContrast(a: string, b: string): number {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export function contrastingInk(color: string): string {
  return colorContrast(color, '#000000') >= colorContrast(color, '#ffffff') ? '#000000' : '#ffffff';
}

/** Ajusta el acento para que siga legible como enlace y botón en ambos modos. */
export function accentPalette(color: string, dark: boolean) {
  const surface = dark ? '#1b1c1f' : '#fffdf9';
  const paper = dark ? '#131416' : '#f6f3ec';
  const target = dark ? '#ffffff' : '#000000';
  let accent = color;
  for (let i = 1; i <= 100 && (colorContrast(accent, surface) < 4.5 || colorContrast(accent, paper) < 4.5); i++) {
    accent = mix(color, target, i / 100);
  }
  const ink = contrastingInk(accent);
  const hover = mix(accent, ink === '#ffffff' ? '#000000' : '#ffffff', 0.12);
  // El fondo y la tinta de los iconos conservan el tono de acento.
  const soft = mix(surface, accent, 0.12);
  let softInk = accent;
  for (let i = 1; i <= 100 && colorContrast(softInk, soft) < 4.5; i++) {
    softInk = mix(accent, target, i / 100);
  }
  return { accent, ink, hover, soft, softInk };
}

function option<T extends string>(list: readonly T[], value: unknown): T | undefined {
  return typeof value === 'string' && list.includes(value as T) ? (value as T) : undefined;
}
export function customLinkIcon(theme: ProfileTheme, id: string) {
  return option(PROFILE_ICONS, theme.custom?.linkIcons?.[id]);
}

/** Único adaptador para el SSR y la vista previa React. Nunca permite CSS/HTML arbitrario. */
export function profileAppearance(theme: ProfileTheme) {
  const custom = theme.custom ?? {};
  const attributes = {
    'data-profile-mode': theme.mode,
    'data-profile-layout': option(PROFILE_LAYOUTS, custom.layout),
    'data-profile-font': option(PROFILE_FONTS, custom.font),
    'data-profile-corners': option(PROFILE_CORNERS, custom.corners),
    'data-profile-background': option(PROFILE_BACKGROUNDS, custom.backgroundStyle),
    'data-profile-card': option(PROFILE_CARDS, custom.cardStyle),
    'data-profile-links': option(PROFILE_LINK_STYLES, custom.linkStyle),
    'data-profile-accent': valid(custom.accent) ? 'custom' : undefined,
    'data-profile-canvas': valid(custom.background) ? 'custom' : undefined,
  };
  const variables: Record<string, string> = {};
  if (valid(custom.accent))
    for (const dark of [false, true]) {
      const p = accentPalette(custom.accent, dark);
      const suffix = dark ? 'dark' : 'light';
      Object.entries(p).forEach(([key, value]) => {
        variables[`--pf-accent-${suffix}-${key}`] = value;
      });
    }
  if (valid(custom.background)) {
    variables['--pf-canvas'] = custom.background;
    variables['--pf-canvas-ink'] = contrastingInk(custom.background);
    variables['--pf-canvas-tint'] = mix(
      custom.background,
      variables['--pf-canvas-ink'] === '#ffffff' ? '#000000' : '#ffffff',
      0.15,
    );
  }
  if (typeof custom.css === 'string') Object.assign(variables, parseProfileCss(custom.css) ?? {});
  return {
    attributes,
    variables,
    style:
      Object.entries(variables)
        .map(([k, v]) => `${k}:${v}`)
        .join(';') || undefined,
  };
}
