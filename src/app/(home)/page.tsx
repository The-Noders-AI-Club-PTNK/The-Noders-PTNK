import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight } from 'lucide-react'
import { SITE_CONFIG, SOCIAL_LINKS } from '@/lib/constants'
import { generateMetadata as generateSEOMetadata, generateOrganizationSchema } from '@/lib/seo'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase'
import { CONTESTS, PROGRAM_TOTALS } from '@/lib/programs'
import { Container, Mono, PrimaryLink, SecondaryLink, SectionHeader, SectionTitle, TextLink } from '@/components/editorial'

// Revalidate every hour (on-demand revalidatePath runs on post/product edits)
export const revalidate = 3600

export const metadata = generateSEOMetadata({
  title: 'Home',
  description: SITE_CONFIG.description,
  keywords: ['AI workshops', 'student-led tech community', 'PTNK projects', 'high school developers'],
  url: '/',
})

/**
 * Optional static fallback if real event photography is placed in /public.
 * Priority is: admin-pinned post -> HERO_PHOTO -> latest Community Activities post.
 */
const HERO_PHOTO: { src: string; alt: string; caption: string } | null = null

interface HomeProject {
  id: string
  title: string
  description: string
  tech_stack: string[] | null
  created_at: string
  thumbnail_url?: string | null
  thumbnail_image?: { public_url: string; alt_text?: string | null } | null
}

interface HomePost {
  id: string
  title: string
  slug: string
  category: string
  summary: string | null
  reading_time: number | null
  published_at: string | null
  created_at: string
  author?: { full_name: string | null } | null
  thumbnail_image?: { public_url: string; alt_text?: string | null } | null
}

interface HomeMember {
  id: string
  full_name: string | null
  username: string | null
  role: string
}

const PROJECT_FIELDS = `
  id,
  title,
  description,
  tech_stack,
  created_at,
  thumbnail_url,
  thumbnail_image:images(public_url, alt_text)
`

const POST_FIELDS = `
  id,
  title,
  slug,
  category,
  summary,
  reading_time,
  published_at,
  created_at,
  author:profiles!posts_author_id_fkey(full_name),
  thumbnail_image:images!posts_thumbnail_image_id_fkey(public_url, alt_text)
`

async function getHomeData() {
  const supabase = createClient()
  try {
    const [projectsCount, featured, recent, posts, pinnedPosts, members] = await Promise.all([
      supabase.from('projects').select('*', { count: 'exact', head: true }).in('status', ['active', 'completed']),
      supabase
        .from('projects')
        .select(PROJECT_FIELDS)
        .eq('featured', true)
        .in('status', ['active', 'completed'])
        .order('created_at', { ascending: false })
        .limit(4),
      supabase
        .from('projects')
        .select(PROJECT_FIELDS)
        .in('status', ['active', 'completed'])
        .order('created_at', { ascending: false })
        .limit(4),
      supabase
        .from('posts')
        .select(POST_FIELDS)
        .eq('status', 'published')
        .eq('category', 'Community Activities')
        .order('published_at', { ascending: false })
        .limit(4),
      supabase
        .from('posts')
        .select(POST_FIELDS)
        .eq('status', 'published')
        .eq('featured', true)
        .not('thumbnail_image_id', 'is', null)
        .order('published_at', { ascending: false })
        .limit(1),
      supabase.from('profiles').select('id, full_name, username, role').order('full_name', { ascending: true }),
    ])

    // Featured projects lead; top up with the newest ones to always show four.
    const seen = new Set<string>()
    const projects = [...((featured.data as unknown as HomeProject[]) || []), ...((recent.data as unknown as HomeProject[]) || [])]
      .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
      .slice(0, 4)

    const memberList = ((members.data as HomeMember[]) || []).sort((a, b) => {
      const aCore = a.role === 'admin' ? 0 : 1
      const bCore = b.role === 'admin' ? 0 : 1
      return aCore - bCore || (a.full_name || '').localeCompare(b.full_name || '')
    })

    type RawHomePost = Omit<HomePost, 'author'> & {
      author?: { full_name: string | null } | Array<{ full_name: string | null }> | null
    }
    const normalizePost = (p: RawHomePost): HomePost => ({
      ...p,
      author: Array.isArray(p.author) ? p.author[0] : p.author,
    })

    const pinnedPost = ((pinnedPosts.data as unknown as RawHomePost[]) || []).map(normalizePost)[0] ?? null

    return {
      projectsCount: projectsCount.count || 0,
      projects,
      posts: ((posts.data as unknown as RawHomePost[]) || []).map(normalizePost),
      pinnedPost,
      members: memberList,
    }
  } catch (error) {
    console.error('Failed to load homepage data:', error)
    return { projectsCount: 0, projects: [] as HomeProject[], posts: [] as HomePost[], pinnedPost: null as HomePost | null, members: [] as HomeMember[] }
  }
}

function formatDate(value: string | null | undefined) {
  if (!value) return ''
  return new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })
}

/** Emoji in titles read as noise next to the editorial type. */
function cleanTitle(title: string) {
  return title.replace(/(?:[\u2600-\u27BF]|[\uD83C-\uDBFF][\uDC00-\uDFFF])\uFE0F?\s*/g, '').trim()
}

function projectImage(p: HomeProject) {
  return p.thumbnail_image?.public_url || p.thumbnail_url || null
}

function postToHeroFigure(post: HomePost) {
  return {
    src: post.thumbnail_image!.public_url,
    alt: post.thumbnail_image!.alt_text || cleanTitle(post.title),
    caption: cleanTitle(post.title),
    href: `/posts/${post.slug}`,
  }
}

export default async function HomePage() {
  const { projectsCount, projects, posts, pinnedPost, members } = await getHomeData()
  const paic = CONTESTS[0]

  const heroFallback = posts.find((p) => p.category === 'Community Activities' && p.thumbnail_image?.public_url)
  const heroFigure = pinnedPost?.thumbnail_image?.public_url
    ? postToHeroFigure(pinnedPost)
    : HERO_PHOTO
      ? { src: HERO_PHOTO.src, alt: HERO_PHOTO.alt, caption: HERO_PHOTO.caption, href: null as string | null }
      : heroFallback
        ? postToHeroFigure(heroFallback)
        : null

  const courseFacts = [
    { value: '144', label: 'total registrations', note: 'snapshot 02 Dec 2026' },
    { value: '82 / 62', label: 'PTNK / non-PTNK', note: '56.9% PTNK learners' },
    { value: '82', label: 'starting from zero', note: 'no prior AI experience' },
    { value: '96 / 68', label: 'VOAI / VAIO interest', note: '92 interested in research' },
    { value: '14 × 3h', label: '42h live instruction', note: '12 Dec 2026 – 20 Mar 2027' },
  ]

  const facts = [
    { value: members.length, label: 'members' },
    { value: projectsCount, label: 'products shipped' },
    { value: PROGRAM_TOTALS.contests, label: 'AI contests run' },
    { value: PROGRAM_TOTALS.paicSubmissions, label: `submissions at ${paic.shortName}` },
    { value: PROGRAM_TOTALS.courseSessions, label: 'course sessions taught' },
  ]

  const pillars = [
    {
      title: 'Build',
      body: 'Members ship tools classmates actually use — IELTS 4 Life grades Task 2 essays, SAT Revision Hub keeps a free, up-to-date question bank.',
      link: `See ${projectsCount} products`,
      href: '/products',
    },
    {
      title: 'Compete',
      body: 'We run AI contests on our own platform, modelled on VOAI and IOAI. Real data, hidden test sets, a public leaderboard.',
      link: 'Contest archive',
      href: '/contest',
    },
    {
      title: 'Learn',
      body: 'Short courses taught by members. Intro to Data Science & AI with PRISEE covered tabular data, vision and NLP in four sessions.',
      link: 'Courses',
      href: '/education',
    },
  ]

  const steps = [
    { n: '01', title: 'Follow along', body: 'Contests and courses are announced on our Facebook page first.' },
    { n: '02', title: 'Join a workshop or contest', body: 'Open to every PTNK student, beginners included.' },
    { n: '03', title: 'Become a member', body: 'Reach out to the core team when recruitment opens.' },
  ]

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(generateOrganizationSchema()) }}
      />

      {/* Navy field: hero + facts as one block, directly under the glass nav */}
      <section className="bg-navy text-white">
        <Container className="flex flex-wrap items-center gap-14 pt-10 pb-14 sm:pt-14 sm:pb-[72px] lg:pt-16">
          <div className="min-w-0 flex-[1_1_500px]">
            <p className="mb-5 text-[15px] text-on-navy">High School for the Gifted VNUHCM · Road to VOAI 2026–2027</p>
            <h1 className="mb-6 max-w-[620px] text-[36px] sm:text-[46px] lg:text-[56px] font-bold leading-[1.05] tracking-[-0.035em]">
              Road to VOAI 2026–2027: Learn AI from zero, for free.
            </h1>
            <p className="mb-5 max-w-[540px] text-lg leading-relaxed text-on-navy">
              Taking beginners from Python and
              math to PyTorch, computer vision, NLP, LLMs, and 13 hands-on mini-contests for VOAI &amp; IOAI 2027.
            </p>
            <p className="mb-8 max-w-[540px] font-mono text-[13px] leading-relaxed text-on-navy/90">
              100% free &amp; online · Saturdays 19:00–22:00 · 144 registrations (82 PTNK · 82 beginners)
            </p>
            {/* see what we've built + join now */}
            {/* <div className="flex flex-wrap items-center gap-3.5">
              <Link
                href="/products"
                className="inline-flex min-h-[50px] items-center gap-2.5 rounded-md bg-white px-[22px] font-semibold text-navy-dark transition-colors hover:bg-on-navy"
              >
                See what we&apos;ve built
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="#join"
                className="inline-flex min-h-[50px] items-center rounded-md border border-white/55 px-[22px] font-semibold text-white transition-colors hover:border-white"
              >
                How to join
              </a>
            </div> */}
            <div className="flex flex-wrap items-center gap-3.5">
              <Link
                href="/course-application"
                className="inline-flex min-h-[50px] items-center gap-2.5 rounded-md bg-white px-[22px] font-semibold text-navy-dark transition-colors hover:bg-on-navy"
              >
                Register now
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="/booklet-roadtoai2627"
                className="inline-flex min-h-[50px] items-center rounded-md border border-white/55 px-[22px] font-semibold text-white transition-colors hover:border-white"
              >
                Learn more
              </a>
            </div>
          </div>

          {heroFigure && (
            <figure className="m-0 min-w-0 flex-[1_1_520px]">
              {/* 16:9 frame matches the source screenshots, so nothing is cropped. */}
              <div className="relative aspect-video overflow-hidden rounded-lg ring-1 ring-white/25">
                <Image
                  src={heroFigure.src}
                  alt={heroFigure.alt}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 600px"
                  className="object-cover"
                />
              </div>
              <figcaption className="mt-3 text-sm text-on-navy">
                {heroFigure.href ? (
                  <>
                    {heroFigure.caption} —{' '}
                    <Link href={heroFigure.href} className="text-white underline underline-offset-[3px] hover:text-on-navy">
                      read it
                    </Link>
                  </>
                ) : (
                  heroFigure.caption
                )}
              </figcaption>
            </figure>
          )}
        </Container>

        <Container>
          <div className="border-t border-white/[0.22] pt-7 pb-7">
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <p className="font-mono text-xs uppercase tracking-[0.08em] text-white/90">
                Road to VOAI 2026–2027 · Course &amp; registration stats
              </p>
              <p className="text-xs text-on-navy/80">
                Registration snapshot (02 Dec 2026) &amp; VAIO qualification round result (04 Nov 2026)
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
              {courseFacts.map((fact) => (
                <div key={fact.label} className="flex flex-col-reverse justify-end gap-1.5 pr-5">
                  <dt className="text-sm leading-snug text-on-navy">
                    {fact.label}
                    <span className="mt-0.5 block text-xs text-on-navy/75">{fact.note}</span>
                  </dt>
                  <dd className="font-mono text-[24px] sm:text-[28px] font-medium leading-none tracking-[-0.02em] text-white">
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="border-t border-white/[0.22] pt-6">
            <p className="font-mono text-xs uppercase tracking-[0.08em] text-on-navy/80">
              The Noders PTNK · Community totals
            </p>
            <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
              {facts.map((fact) => (
                <div key={fact.label} className="flex flex-col-reverse gap-2 pt-5 pb-8 pr-5">
                  <dt className="text-sm leading-snug text-on-navy">{fact.label}</dt>
                  <dd className="font-mono text-[36px] font-medium leading-none tracking-[-0.02em] text-white">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Container>
      </section>

      {/* Community activities — the club's most important recaps, shown first */}
      {posts.length > 0 && (
        <section className="pt-20 sm:pt-28">
          <Container>
            <SectionHeader
              title="Community activities"
              href={`/posts?category=${encodeURIComponent('Community Activities')}`}
              linkLabel="All activities"
            />
            <div data-stagger className="grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {posts.map((post) => (
                <Link key={post.id} href={`/posts/${post.slug}`} className="zoom group flex flex-col gap-3">
                  <div className="relative aspect-video overflow-hidden rounded-lg bg-paper">
                    {post.thumbnail_image?.public_url && (
                      <Image
                        src={post.thumbnail_image.public_url}
                        alt={post.thumbnail_image.alt_text || cleanTitle(post.title)}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 300px"
                        className="object-cover"
                      />
                    )}
                  </div>
                  <Mono className="mt-1.5">{formatDate(post.published_at || post.created_at)}</Mono>
                  <h3 className="text-[19px] font-bold leading-snug tracking-[-0.01em] text-text-primary group-hover:text-link transition-colors">
                    {cleanTitle(post.title)}
                  </h3>
                  {post.summary && (
                    <p className="text-[15px] leading-relaxed text-text-secondary line-clamp-3">{post.summary}</p>
                  )}
                </Link>
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* What we do */}
      <section className="pt-20 sm:pt-28">
        <Container>
          <SectionTitle className="mb-12 max-w-[640px]">Three things we do, and proof that we do them.</SectionTitle>
          <div data-stagger className="grid grid-cols-1 gap-x-12 md:grid-cols-3">
            {pillars.map((p) => (
              <div key={p.title} className="flex flex-col gap-3.5 border-t-2 border-link pt-[22px] pb-8">
                <h3 className="text-2xl font-bold tracking-[-0.015em] text-text-primary">{p.title}</h3>
                <p className="text-text-secondary leading-relaxed">{p.body}</p>
                <TextLink href={p.href} className="mt-auto text-[15px]">
                  {p.link} →
                </TextLink>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Featured story */}
      <section className="pt-16 sm:pt-24">
        <Container>
          <article className="flex flex-wrap items-center gap-12 rounded-[10px] bg-paper p-5 sm:p-8 lg:p-10">
            <div className="relative aspect-video min-w-0 flex-[1_1_480px] overflow-hidden rounded-md">
              <Image
                src={paic.coverImage}
                alt={`${paic.title} on The Noders competition platform`}
                fill
                sizes="(max-width: 1024px) 100vw, 600px"
                className="object-cover"
              />
            </div>
            <div className="flex min-w-0 flex-[1_1_400px] flex-col gap-[18px]">
              <p className="text-sm text-text-secondary">Contest recap</p>
              <h2 className="text-[26px] sm:text-[34px] font-bold leading-[1.15] tracking-[-0.02em] text-text-primary">
                {paic.shortName}: 54 students tried to grade IELTS essays with AI
              </h2>
              <p className="text-text-secondary leading-relaxed">
                Two weeks, 891 submissions, one metric — mean absolute error against real examiner scores. The private
                test set decided it.
              </p>
              <table className="w-full border-collapse text-[15px]">
                <caption className="pb-2 text-left text-[13px] text-text-tertiary">
                  Final standings · average MAE, lower is better
                </caption>
                <tbody>
                  {paic.standings.rows.slice(0, 3).map((row, i) => (
                    <tr key={row.name} className="border-t border-dark-border">
                      <td className={cn('w-10 py-[11px] font-mono', i === 0 ? 'text-link' : 'text-text-tertiary')}>
                        {String(i + 1).padStart(2, '0')}
                      </td>
                      <td className="py-[11px] font-semibold text-text-primary">{row.name}</td>
                      <td className="py-[11px] text-right font-mono text-text-secondary">{row.b}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex flex-wrap gap-x-6 gap-y-3 text-[15px] font-semibold">
                {paic.postSlug && <TextLink href={`/posts/${paic.postSlug}`}>Read the recap →</TextLink>}
                <Link href={`/contest/${paic.slug}`} className="text-text-primary hover:text-link transition-colors">
                  Full leaderboard
                </Link>
              </div>
            </div>
          </article>
        </Container>
      </section>

      {/* Products */}
      {projects.length > 0 && (
        <section className="pt-20 sm:pt-28">
          <Container>
            <SectionHeader title="Recently shipped" href="/products" linkLabel={`All ${projectsCount} products`} />
            <div data-stagger className="grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {projects.map((p) => (
                <Link key={p.id} href={`/products/${p.id}`} className="zoom group flex flex-col gap-3">
                  <div className="relative aspect-[16/10] overflow-hidden rounded-lg bg-paper">
                    {projectImage(p) && (
                      <Image
                        src={projectImage(p)!}
                        alt={p.thumbnail_image?.alt_text || `${p.title} screenshot`}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 300px"
                        className="object-cover"
                      />
                    )}
                  </div>
                  <h3 className="mt-1.5 text-[19px] font-bold tracking-[-0.01em] text-text-primary group-hover:text-link transition-colors">
                    {p.title}
                  </h3>
                  <p className="text-[15px] leading-relaxed text-text-secondary line-clamp-3">{p.description}</p>
                  {p.tech_stack && p.tech_stack.length > 0 && (
                    <span className="text-[13px] text-text-tertiary">{p.tech_stack.slice(0, 3).join(' · ')}</span>
                  )}
                </Link>
              ))}
            </div>
          </Container>
        </section>
      )}

      {/* People */}
      {members.length > 0 && (
        <section id="people" className="pt-20 sm:pt-28">
          <Container>
            <div className="flex flex-wrap gap-x-16 gap-y-8">
              <div className="min-w-0 flex-[1_1_300px]">
                <SectionTitle className="mb-4">The people</SectionTitle>
                <p className="mb-5 text-text-secondary leading-relaxed">
                  Students who code, write, teach and run contests. Everything on this site was made by someone on this
                  list.
                </p>
                <p className="flex items-center gap-2 text-sm text-text-tertiary">
                  <span className="inline-block h-2 w-2 rounded-full bg-link" />
                  Core team
                </p>
              </div>
              <ul data-stagger className="grid min-w-0 flex-[2_1_560px] grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-8">
                {members.map((m) => (
                  <li key={m.id} className="flex items-center gap-2.5 border-t border-rule py-3 text-[15px]">
                    <span
                      className={cn('inline-block h-2 w-2 shrink-0 rounded-full', m.role === 'admin' ? 'bg-link' : 'bg-control')}
                      aria-hidden="true"
                    />
                    <Link href={`/members/${m.id}`} className="truncate text-text-primary hover:text-link transition-colors">
                      {m.full_name || m.username}
                    </Link>
                    {m.role === 'admin' && <span className="sr-only">(core team)</span>}
                  </li>
                ))}
              </ul>
            </div>
          </Container>
        </section>
      )}

      {/* Join — a grey panel on the page ground, kept apart from the navy footer */}
      <section id="join" className="py-20 sm:py-28">
        <Container>
          <div className="flex flex-wrap gap-x-16 gap-y-10 rounded-xl bg-paper p-7 sm:p-10 lg:p-14">
            <div className="min-w-0 flex-[1_1_360px]">
              <h2 className="mb-4 text-[32px] sm:text-[40px] lg:text-[48px] font-bold leading-[1.05] tracking-[-0.03em] text-text-primary">
                Want in?
              </h2>
              <p className="mb-7 max-w-[440px] text-lg text-text-secondary">
                No experience required — our workshops and contests are built for beginners too.
              </p>
              <div className="flex flex-wrap gap-3">
                <PrimaryLink href="/contact">Contact us</PrimaryLink>
                <SecondaryLink href={SOCIAL_LINKS.facebook} external>
                  Follow on Facebook
                </SecondaryLink>
              </div>
            </div>
            <ol className="flex min-w-0 flex-[1_1_420px] flex-col">
              {steps.map((s) => (
                <li key={s.n} className="flex gap-5 border-t border-[#2A2E37] py-[18px]">
                  <Mono className="pt-[3px] text-link">{s.n}</Mono>
                  <div>
                    <div className="text-[17px] font-semibold text-text-primary">{s.title}</div>
                    <div className="text-[15px] text-text-secondary">{s.body}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </Container>
      </section>
    </>
  )
}
