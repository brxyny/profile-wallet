import type { BrandPlatform, Platform } from './catalog.ts';

const hosts: Record<BrandPlatform, readonly string[]> = {
  linkedin: ['linkedin.com'],
  github: ['github.com', 'github.io'],
  gitlab: ['gitlab.com', 'gitlab.io'],
  behance: ['behance.net'],
  dribbble: ['dribbble.com'],
  instagram: ['instagram.com'],
  tiktok: ['tiktok.com'],
  youtube: ['youtube.com', 'youtu.be'],
  x: ['x.com', 'twitter.com'],
  facebook: ['facebook.com', 'fb.me', 'fb.com'],
  whatsapp_business: [],
  whatsapp: ['whatsapp.com', 'wa.me'],
  threads: ['threads.net', 'threads.com'],
  bluesky: ['bsky.app', 'bsky.social'],
  telegram: ['t.me', 'telegram.me', 'telegram.org'],
  discord: ['discord.com', 'discord.gg'],
  pinterest: ['pinterest.com', 'pin.it'],
  reddit: ['reddit.com', 'redd.it'],
  twitch: ['twitch.tv'],
  spotify: ['spotify.com'],
  soundcloud: ['soundcloud.com'],
  medium: ['medium.com'],
  mastodon: ['mastodon.social', 'mastodon.online'],
  stackoverflow: ['stackoverflow.com'],
  figma: ['figma.com'],
  codepen: ['codepen.io'],
  patreon: ['patreon.com'],
  snapchat: ['snapchat.com'],
  vimeo: ['vimeo.com'],
  signal: ['signal.me', 'signal.org'],
  devto: ['dev.to'],
  paypal: ['paypal.com', 'paypal.me'],
  etsy: ['etsy.com'],
  unsplash: ['unsplash.com'],
  flickr: ['flickr.com', 'flic.kr'],
  substack: ['substack.com'],
  notion: ['notion.so', 'notion.site'],
};

/** Recognition only: no network requests, no substring matches, no change to the URL. */
export function inferPlatform(url: string): Platform | null {
  try {
    const host = new URL(url.includes('://') ? url : `https://${url}`).hostname.toLowerCase().replace(/\.$/, '');
    for (const [platform, domains] of Object.entries(hosts)) {
      if (domains.some((domain) => host === domain || host.endsWith(`.${domain}`))) return platform as BrandPlatform;
    }
    if (host === 'calendly.com' || host.endsWith('.calendly.com')) return 'calendly';
  } catch {
    /* incomplete URL in the editor */
  }
  return null;
}
