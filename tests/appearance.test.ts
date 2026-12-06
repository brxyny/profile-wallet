import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accentPalette, colorContrast, customLinkIcon, profileAppearance } from '../src/modules/profiles/appearance.ts';
import { parseProfileCss } from '../src/modules/profiles/custom-css.ts';
import { BRAND_PLATFORMS, brandIcon, PLATFORMS, type ProfileTheme } from '../src/modules/profiles/catalog.ts';
import { themeSchema, linkInputSchema } from '../src/modules/profiles/validation.ts';
import { inferPlatform } from '../src/modules/profiles/platforms.ts';
import { iconShape, linkIcon, svg } from '../src/web/components/icons.ts';
import { has } from '../src/platform/i18n.ts';

const base: ProfileTheme = { preset: 'arcilla', mode: 'auto', avatarShape: 'circle' };

test('redes: catálogo completo, marcas reales, reconocimiento automático y selección manual', () => {
  const id = '018e5b00-159d-7000-8000-000000000001';
  for (const platform of PLATFORMS) assert.ok(has(`common.platforms.${platform}`), platform);
  for (const platform of BRAND_PLATFORMS) {
    const icon = brandIcon(platform);
    assert.equal(linkIcon('social', platform), icon);
    assert.equal(iconShape(icon).fill, 'currentColor');
    assert.match(svg(icon), /<path d="[A-Za-z0-9]/);
    assert.ok(themeSchema.safeParse({ ...base, custom: { linkIcons: { [id]: icon } } }).success);
    assert.ok(
      linkInputSchema.safeParse({ kind: 'social', platform, label: platform, url: 'https://example.com' }).success,
    );
  }
  assert.equal(inferPlatform('https://www.linkedin.com/in/person'), 'linkedin');
  assert.equal(inferPlatform('youtu.be/example'), 'youtube');
  assert.equal(inferPlatform('https://www.twitter.com/person'), 'x');
  assert.equal(inferPlatform('https://linkedin.com.example.org'), null);
  assert.equal(linkIcon('link', null, 'https://instagram.com/person'), 'brand-instagram');
  assert.equal(linkIcon('link', 'website', 'https://bsky.app/profile/person'), 'brand-bluesky');
  assert.equal(linkIcon('social', 'github', 'https://example.org'), 'brand-github');
  assert.equal(linkIcon('social', null, 'https://example.org'), 'link');
  assert.notEqual(iconShape('brand-linkedin').body, iconShape('brand-instagram').body);
});

test('apariencia: los perfiles existentes conservan su estilo, los cambios admiten solo opciones controladas', () => {
  assert.equal(profileAppearance(base).style, undefined);
  assert.equal(themeSchema.safeParse({ ...base, custom: { background: 'url(https://example.com)' } }).success, false);
  assert.equal(themeSchema.safeParse({ ...base, custom: { css: 'body{display:none}' } }).success, false);
  assert.equal(themeSchema.safeParse({ ...base, custom: { layout: 'invalid' } }).success, false);
  const theme = themeSchema.parse({ ...base, custom: { accent: '#ABCDEF', layout: 'compact', font: 'modern' } });
  assert.equal(theme.custom?.accent, '#abcdef');
  const rendered = profileAppearance(theme);
  assert.equal(rendered.attributes['data-profile-layout'], 'compact');
  assert.match(rendered.style!, /--pf-accent-light-accent:#[0-9a-f]{6}/);
});

test('CSS y los iconos admiten únicamente opciones controladas', () => {
  const id = '018e5b00-159d-7000-8000-000000000001';
  const css = '.pf-card { border-radius: 24px; padding: 18px; }\n.pf-name { font-size: 36px; font-weight: 700; }';
  const theme = themeSchema.parse({ ...base, custom: { css, linkIcons: { [id]: 'sparkle' } } });
  assert.equal(customLinkIcon(theme, id), 'sparkle');
  assert.equal(profileAppearance(theme).variables['--pf-css-card-radius'], '24px');
  assert.equal(profileAppearance(theme).variables['--pf-css-name-size'], '36px');
  for (const invalid of [
    '.pf-card { color: red; }',
    '.pf-card { padding: 999px; }',
    '.pf-name { font-size: 0px; }',
    '.pf-card, .pf-name { padding: 20px; }',
  ])
    assert.equal(parseProfileCss(invalid), null);
  assert.equal(themeSchema.safeParse({ ...base, custom: { linkIcons: { [id]: 'unknown' } } }).success, false);
  assert.equal(themeSchema.safeParse({ ...base, custom: { linkIcons: { invalid: 'heart' } } }).success, false);
});

test('apariencia: acentos personalizados legibles en claro, oscuro y botones', () => {
  for (const hex of ['#ffffff', '#000000', '#ffcc00', '#ff0000', '#7733ea', '#777777', '#006400']) {
    for (const dark of [false, true]) {
      const a = accentPalette(hex, dark);
      assert.ok(colorContrast(a.accent, dark ? '#1b1c1f' : '#fffdf9') >= 4.5);
      assert.ok(colorContrast(a.accent, dark ? '#131416' : '#f6f3ec') >= 4.5);
      assert.ok(colorContrast(a.accent, a.ink) >= 4.5);
      assert.ok(colorContrast(a.hover, a.ink) >= 4.5);
      assert.ok(colorContrast(a.soft, a.softInk) >= 4.5);
    }
  }
  assert.equal(
    profileAppearance({ ...base, custom: { background: '#ffffff' } }).variables['--pf-canvas-ink'],
    '#000000',
  );
  assert.equal(
    profileAppearance({ ...base, custom: { background: '#000000' } }).variables['--pf-canvas-ink'],
    '#ffffff',
  );
});
