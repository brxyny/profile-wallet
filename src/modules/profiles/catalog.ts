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

export const PLATFORMS = [
  'website',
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
  'calendly',
  'whatsapp_business',
  'document',
] as const;
export type Platform = (typeof PLATFORMS)[number];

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

/** Esquema de `profile.theme` (se validará con Zod en la fase C). */
export type ProfileTheme = { preset: ThemePreset; mode: ThemeMode; avatarShape: AvatarShape };
