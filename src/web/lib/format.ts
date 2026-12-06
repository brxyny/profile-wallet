// Utilidades de presentación compartidas por Astro y React (sin dependencias del servidor).

/** "Ana Quispe" → "AQ"; "Café Ccori" → "CC"; un solo nombre → dos primeras letras. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
}

/** Dominio legible de un enlace: "https://www.example.com/x" → "example.com". */
export function displayHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Sugerencia de slug a partir del nombre (ADR-0006): minúsculas, sin tildes, guiones simples. */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
    .replace(/-+$/g, '');
}

export function waLink(e164: string): string {
  return `https://wa.me/${e164.replace(/^\+/, '')}`;
}
