import { NextResponse, type NextRequest } from 'next/server'
import { RESERVED_SLUGS, SLUG_PATTERN } from '@/lib/shortLinks'

/**
 * Short links: thenodersptnk.com/<slug> → the destination saved in
 * /admin/links. Runs before any page renders, so the visitor gets a plain 307
 * and link previews (Messenger, Zalo) follow it. Unknown slugs fall through to
 * the site's normal 404.
 */
export async function middleware(req: NextRequest) {
  // Only follow short links for normal GET/HEAD navigations — skip bot POST/PUT
  // scans, Next.js prefetches, and Server Action requests.
  if (req.method !== 'GET' && req.method !== 'HEAD') return NextResponse.next()
  if (
    req.headers.get('next-router-prefetch') === '1' ||
    req.headers.get('purpose') === 'prefetch' ||
    req.headers.has('next-action')
  ) {
    return NextResponse.next()
  }

  const slug = req.nextUrl.pathname.slice(1).toLowerCase()
  if (slug.length > 64 || !SLUG_PATTERN.test(slug) || RESERVED_SLUGS.has(slug)) {
    return NextResponse.next()
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return NextResponse.next()

  try {
    const res = await fetch(`${url}/rest/v1/rpc/follow_short_link`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_slug: slug }),
      cache: 'no-store',
    })
    if (!res.ok) return NextResponse.next()
    const destination: string | null = await res.json()
    if (!destination) return NextResponse.next()

    const target = destination.startsWith('/') ? new URL(destination, req.nextUrl.origin) : new URL(destination)
    // Keep ?utm_source=... etc. from the short link
    req.nextUrl.searchParams.forEach((v, k) => {
      if (!target.searchParams.has(k)) target.searchParams.set(k, v)
    })
    const out = NextResponse.redirect(target, 307)
    out.headers.set('Cache-Control', 'no-store')
    out.headers.set('X-Robots-Tag', 'noindex')
    return out
  } catch {
    return NextResponse.next()
  }
}

// Only single-segment paths without a dot (no /a/b, no /favicon.ico).
export const config = {
  matcher: '/:slug([^/.]+)',
}
