/** A deliberately small, allowlisted subset of CSS. Values become internal CSS variables, never raw stylesheets. */
const px = (min: number, max: number) => (v: string) =>
  /^\d+px$/.test(v) && Number.parseInt(v) >= min && Number.parseInt(v) <= max;
const weight = (v: string) => /^(400|500|600|700|800)$/.test(v);
const rules: Record<string, Record<string, { variable: string; valid: (v: string) => boolean }>> = {
  '.pf-card': {
    'border-radius': { variable: '--pf-css-card-radius', valid: px(0, 48) },
    padding: { variable: '--pf-css-card-padding', valid: px(12, 40) },
  },
  '.pf-name': {
    'font-size': { variable: '--pf-css-name-size', valid: px(20, 48) },
    'font-weight': { variable: '--pf-css-name-weight', valid: weight },
  },
  '.pf-link': {
    'border-radius': { variable: '--pf-css-link-radius', valid: px(0, 48) },
    'min-height': { variable: '--pf-css-link-height', valid: px(44, 100) },
  },
  '.pf-links': { gap: { variable: '--pf-css-link-gap', valid: px(4, 32) } },
  '.pf-avatar': { 'border-radius': { variable: '--pf-css-avatar-radius', valid: px(0, 64) } },
};

export function parseProfileCss(source: string): Record<string, string> | null {
  if (source.length > 1500) return null;
  const variables: Record<string, string> = {};
  let remaining = source.trim();
  while (remaining) {
    const block = /^(\.[a-z-]+)\s*\{([^{}]*)\}/.exec(remaining);
    if (!block || !Object.hasOwn(rules, block[1]!)) return null;
    const allowed = rules[block[1]!]!;
    for (const line of block[2]!
      .split(';')
      .map((x) => x.trim())
      .filter(Boolean)) {
      const declaration = /^([a-z-]+)\s*:\s*([a-z0-9]+)$/.exec(line);
      if (!declaration || !Object.hasOwn(allowed, declaration[1]!)) return null;
      const rule = allowed[declaration[1]!]!;
      if (!rule.valid(declaration[2]!)) return null;
      variables[rule.variable] = declaration[2]!;
    }
    remaining = remaining.slice(block[0].length).trim();
  }
  return variables;
}
