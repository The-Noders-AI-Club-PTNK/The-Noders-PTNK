import { SITE_CONFIG } from '@/lib/constants'

export interface ShortLink {
  id: string
  slug: string
  destination: string
  title: string | null
  is_active: boolean
  clicks: number
  last_clicked_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

/**
 * Top-level paths the site already uses (src/app, public/) plus a few it is
 * likely to. Pages always win over a short link with the same name, so a link
 * here would never open. Add to this list when a new top-level page ships.
 */
export const RESERVED_SLUGS = new Set([
  // src/app
  'admin', 'api', 'contact', 'contest', 'dashboard', 'education', 'login', 'members',
  'posts', 'privacy', 'products', 'terms', 'verify', 'robots', 'sitemap',
  // public/
  'hero', 'images',
  // vercel.json external rewrites
  'node-frame', 'platform',
  // Next.js and likely future pages
  '_next', 'about', 'auth', 'blog', 'events', 'go', 'links', 'logout', 'news',
  'profile', 'register', 'search', 'settings', 'signup', 'static',
])

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

/**
 * Lowercase, hyphenated, accent-free version of what the admin typed
 * ("Form Tham Gia" → "form-tham-gia"). Pass typing=true while the field is
 * being edited so a hyphen at the end isn't swallowed mid-word.
 */
export function normalizeSlug(input: string, typing = false): string {
  const s = input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 64)
  return typing ? s : s.replace(/-+$/, '')
}

/** Why this slug can't be used, or null if it can. */
export function slugProblem(slug: string): string | null {
  if (!slug) return 'Give the link a name.'
  if (!SLUG_PATTERN.test(slug)) return 'Use lowercase letters, numbers and hyphens.'
  if (RESERVED_SLUGS.has(slug)) return `/${slug} is a page on the site already.`
  return null
}

/** Why this destination can't be used, or null if it can. */
export function destinationProblem(url: string): string | null {
  const v = url.trim()
  if (!v) return 'Paste the address the link should open.'
  if (/\s/.test(v)) return 'The address can’t contain spaces.'
  if (v.startsWith('/') && !v.startsWith('//')) return null
  try {
    const u = new URL(v)
    if (u.protocol === 'http:' || u.protocol === 'https:') return null
  } catch {}
  return 'Use a full address starting with https://, or a path on this site like /education.'
}

/** Host shown before the slug, e.g. thenodersptnk.com */
export const SHORT_HOST = SITE_CONFIG.url.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '')

export const shortUrl = (slug: string) => `${SITE_CONFIG.url.replace(/\/$/, '')}/${slug}`
