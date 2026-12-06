// Catálogos de plantillas y temas del perfil. Los textos visibles salen de i18n (`templates.*`, `themes.*`).

export const TEMPLATE_IDS = [
  'general',
  'desarrollador',
  'fotografo',
  'disenador',
  'estudiante',
  'emprendedor',
  'independiente',
] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export const LINK_KINDS = ['link', 'social', 'project', 'portfolio', 'document', 'cta'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

export const BRAND_PLATFORMS = [
  'linkedin',
  'github',
  'gitlab',
  'behance',
  'dribbble',
  'instagram',
  'tiktok',
  'youtube',
  'x',
  'facebook',
  'whatsapp_business',
  'whatsapp',
  'threads',
  'bluesky',
  'telegram',
  'discord',
  'pinterest',
  'reddit',
  'twitch',
  'spotify',
  'soundcloud',
  'medium',
  'mastodon',
  'stackoverflow',
  'figma',
  'codepen',
  'patreon',
  'snapchat',
  'vimeo',
  'signal',
  'devto',
  'paypal',
  'etsy',
  'unsplash',
  'flickr',
  'substack',
  'notion',
] as const;
export type BrandPlatform = (typeof BRAND_PLATFORMS)[number];
export const PLATFORMS = ['website', ...BRAND_PLATFORMS, 'calendly', 'document'] as const;
export type Platform = (typeof PLATFORMS)[number];
export type BrandIcon = `brand-${BrandPlatform}`;
export const brandIcon = (platform: BrandPlatform): BrandIcon => `brand-${platform}`;

export type TemplateDef = {
  id: TemplateId;
  /** Enlaces sugeridos en el onboarding (paso 4), en orden. */
  suggested: { kind: LinkKind; platform: Platform }[];
  /** Sección destacada del perfil público: proyectos con descripción, galería de portafolio o botón principal. */
  emphasis: 'links' | 'projects' | 'portfolio' | 'cta';
  defaultTheme: ThemePreset;
};

export const TEMPLATES: Record<TemplateId, TemplateDef> = {
  general: {
    id: 'general',
    suggested: [
      { kind: 'social', platform: 'linkedin' },
      { kind: 'link', platform: 'website' },
    ],
    emphasis: 'links',
    defaultTheme: 'arcilla',
  },
  desarrollador: {
    id: 'desarrollador',
    suggested: [
      { kind: 'social', platform: 'github' },
      { kind: 'social', platform: 'linkedin' },
      { kind: 'project', platform: 'website' },
    ],
    emphasis: 'projects',
    defaultTheme: 'grafito',
  },
  fotografo: {
    id: 'fotografo',
    suggested: [
      { kind: 'portfolio', platform: 'website' },
      { kind: 'social', platform: 'instagram' },
      { kind: 'cta', platform: 'calendly' },
    ],
    emphasis: 'portfolio',
    defaultTheme: 'tinta',
  },
  disenador: {
    id: 'disenador',
    suggested: [
      { kind: 'portfolio', platform: 'behance' },
      { kind: 'social', platform: 'dribbble' },
      { kind: 'social', platform: 'linkedin' },
    ],
    emphasis: 'portfolio',
    defaultTheme: 'ciruela',
  },
  estudiante: {
    id: 'estudiante',
    suggested: [
      { kind: 'social', platform: 'linkedin' },
      { kind: 'document', platform: 'document' },
      { kind: 'project', platform: 'github' },
    ],
    emphasis: 'links',
    defaultTheme: 'mar',
  },
  emprendedor: {
    id: 'emprendedor',
    suggested: [
      { kind: 'cta', platform: 'website' },
      { kind: 'social', platform: 'instagram' },
      { kind: 'social', platform: 'facebook' },
    ],
    emphasis: 'cta',
    defaultTheme: 'bosque',
  },
  independiente: {
    id: 'independiente',
    suggested: [
      { kind: 'cta', platform: 'calendly' },
      { kind: 'social', platform: 'linkedin' },
      { kind: 'link', platform: 'website' },
    ],
    emphasis: 'cta',
    defaultTheme: 'arcilla',
  },
};

export const THEME_PRESETS = ['arcilla', 'tinta', 'bosque', 'mar', 'grafito', 'ciruela'] as const;
export type ThemePreset = (typeof THEME_PRESETS)[number];
export type ThemeMode = 'auto' | 'light' | 'dark';
export type AvatarShape = 'circle' | 'rounded' | 'square';

export const PROFILE_LAYOUTS = ['classic', 'centered', 'compact'] as const;
export const PROFILE_FONTS = ['editorial', 'modern', 'mono'] as const;
export const PROFILE_CORNERS = ['rounded', 'soft', 'square'] as const;
export const PROFILE_BACKGROUNDS = ['gradient', 'solid', 'dots'] as const;
export const PROFILE_CARDS = ['paper', 'flat', 'outline'] as const;
export const PROFILE_LINK_STYLES = ['card', 'outline', 'minimal'] as const;
export const GENERIC_PROFILE_ICONS = [
  'link',
  'globe',
  'camera',
  'code',
  'briefcase',
  'bag',
  'cap',
  'image',
  'user',
  'heart',
  'sparkle',
  'mail',
  'calendar',
] as const;
export const PROFILE_ICONS = [...GENERIC_PROFILE_ICONS, ...BRAND_PLATFORMS.map(brandIcon)] as const;
export type ProfileIcon = (typeof PROFILE_ICONS)[number];
export type ProfileAppearance = {
  accent?: string;
  background?: string;
  layout?: (typeof PROFILE_LAYOUTS)[number];
  font?: (typeof PROFILE_FONTS)[number];
  corners?: (typeof PROFILE_CORNERS)[number];
  backgroundStyle?: (typeof PROFILE_BACKGROUNDS)[number];
  cardStyle?: (typeof PROFILE_CARDS)[number];
  linkStyle?: (typeof PROFILE_LINK_STYLES)[number];
  linkIcons?: Record<string, ProfileIcon>;
  css?: string;
};

/** Esquema persistido en JSON: los perfiles anteriores funcionan sin personalización avanzada. */
export type ProfileTheme = {
  preset: ThemePreset;
  mode: ThemeMode;
  avatarShape: AvatarShape;
  custom?: ProfileAppearance;
};
