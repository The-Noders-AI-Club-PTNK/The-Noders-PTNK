'use client'

import { useCallback, useEffect, useState } from 'react'
import { useAdmin } from '@/components/admin/AdminContext'
import { useToast } from '@/components/Toast'
import { useConfirm } from '@/components/ConfirmDialog'
import { btnGhost, btnPrimary, btnSecondary, fieldClass, hintClass, labelClass } from '@/components/dashboard/ui'
import { createClient } from '@/lib/supabase'
import { formatDay } from '@/lib/dashboard'
import { SHORT_HOST, destinationProblem, normalizeSlug, shortUrl, slugProblem, type ShortLink } from '@/lib/shortLinks'
import { cn } from '@/lib/utils'

const db = () => createClient() as any

type Draft = { slug: string; destination: string; title: string }
const EMPTY: Draft = { slug: '', destination: '', title: '' }

/** Turn a Supabase error into something an admin can act on. */
function saveError(error: any, slug: string) {
  if (error?.code === '23505') return `/${slug} is already taken. Pick another name or edit that link.`
  if (error?.code === '42P01') return 'The short_links table doesn’t exist yet. Run migration 030 first.'
  return error?.message || 'Couldn’t save'
}

export default function LinksAdminPage() {
  const { ready } = useAdmin()
  const { showToast } = useToast()
  const { confirm } = useConfirm()
  const [links, setLinks] = useState<ShortLink[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await db().from('short_links').select('*').order('created_at', { ascending: false })
    if (error) setLoadError(saveError(error, ''))
    else {
      setLoadError(null)
      setLinks(data)
    }
  }, [])

  useEffect(() => {
    if (ready) load()
  }, [ready, load])

  const create = async (d: Draft) => {
    const { error } = await db().from('short_links').insert({ slug: d.slug, destination: d.destination, title: d.title || null })
    if (error) {
      showToast('error', saveError(error, d.slug))
      return false
    }
    await load()
    showToast('success', `${SHORT_HOST}/${d.slug} is live`)
    return true
  }

  const update = async (link: ShortLink, changes: Partial<ShortLink>, ok: string) => {
    const { error } = await db().from('short_links').update(changes).eq('id', link.id)
    if (error) {
      showToast('error', saveError(error, changes.slug || link.slug))
      return false
    }
    await load()
    showToast('success', ok)
    return true
  }

  const remove = async (link: ShortLink) => {
    const yes = await confirm({
      title: `Delete /${link.slug}?`,
      message: `Anyone who opens ${SHORT_HOST}/${link.slug} gets a “page not found”. Turn it off instead if you might want it back.`,
      confirmText: 'Delete',
      variant: 'danger',
    })
    if (!yes) return
    const { error } = await db().from('short_links').delete().eq('id', link.id)
    if (error) return showToast('error', saveError(error, link.slug))
    await load()
    showToast('success', `/${link.slug} deleted`)
  }

  const copy = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(shortUrl(slug))
      showToast('success', 'Link copied')
    } catch {
      showToast('error', 'Couldn’t copy — select the link and copy it by hand')
    }
  }

  if (!ready || (!links && !loadError)) return <div aria-busy="true" className="h-[480px] animate-pulse rounded-xl bg-paper" />

  if (loadError) {
    return (
      <div className="rounded-xl border border-rule bg-paper p-6">
        <h2 className="mb-1.5 text-lg font-bold">Short links aren’t set up yet</h2>
        <p className="text-sm text-text-secondary">{loadError}</p>
      </div>
    )
  }

  const q = query.trim().toLowerCase()
  const rows = (links || []).filter((l) => !q || [l.slug, l.title || '', l.destination].some((s) => s.toLowerCase().includes(q)))
  const totalClicks = (links || []).reduce((n, l) => n + l.clicks, 0)

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <section aria-labelledby="links" className="order-2 lg:order-1">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h2 id="links" className="text-[22px] font-bold tracking-[-0.01em]">
            Short links <span className="font-mono text-[15px] font-normal text-text-tertiary">{links!.length}</span>
          </h2>
          {links!.length > 6 && (
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a link"
              aria-label="Find a link"
              className={cn(fieldClass, 'min-h-[38px] w-full sm:w-[240px]')}
            />
          )}
        </div>

        {links!.length === 0 ? (
          <p className="border-t border-rule px-2 py-8 text-text-tertiary">No short links yet. Make the first one on the right — a join form is a good start.</p>
        ) : rows.length === 0 ? (
          <p className="border-t border-rule px-2 py-8 text-text-tertiary">Nothing matches “{query}”.</p>
        ) : (
          <ul>
            {rows.map((l) =>
              editing === l.id ? (
                <li key={l.id} className="border-t border-rule px-2 py-5">
                  <LinkForm
                    initial={{ slug: l.slug, destination: l.destination, title: l.title || '' }}
                    originalSlug={l.slug}
                    submitLabel="Save"
                    onCancel={() => setEditing(null)}
                    onSubmit={async (d) => {
                      const ok = await update(l, { slug: d.slug, destination: d.destination, title: d.title || null }, `/${d.slug} saved`)
                      if (ok) setEditing(null)
                      return ok
                    }}
                  />
                </li>
              ) : (
                <li key={l.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule px-2 py-3.5 hover:bg-[#12151B] lg:grid lg:grid-cols-[minmax(0,1fr)_96px_92px_auto]">
                  <span className="min-w-0 flex-[1_1_100%] lg:flex-none">
                    <span className="flex flex-wrap items-baseline gap-x-2.5">
                      <a href={shortUrl(l.slug)} target="_blank" rel="noreferrer" className={cn('font-bold hover:text-link', !l.is_active && 'text-text-tertiary line-through decoration-1')}>
                        <span className="font-normal text-text-tertiary">{SHORT_HOST}/</span>
                        {l.slug}
                      </a>
                      {l.title && <span className="text-sm text-text-secondary">{l.title}</span>}
                    </span>
                    <a href={l.destination} target="_blank" rel="noreferrer" title={l.destination} className="mt-0.5 block truncate text-[13px] text-text-tertiary hover:text-text-secondary">
                      → {l.destination}
                    </a>
                  </span>
                  <span className="text-[13px] text-text-tertiary" title={l.last_clicked_at ? `Last opened ${formatDay(l.last_clicked_at)}` : 'Not opened yet'}>
                    <span className="font-mono text-[15px] text-text-primary">{l.clicks.toLocaleString()}</span> {l.clicks === 1 ? 'click' : 'clicks'}
                  </span>
                  <button
                    type="button"
                    onClick={() => update(l, { is_active: !l.is_active }, l.is_active ? `/${l.slug} turned off` : `/${l.slug} is live again`)}
                    className={cn('justify-self-start rounded-full border px-2.5 py-1 text-[13px]', l.is_active ? 'border-[#2E5C45] text-[#6FD39F]' : 'border-control text-text-tertiary')}
                    title={l.is_active ? 'Turn off (the link shows “page not found”)' : 'Turn back on'}
                  >
                    {l.is_active ? '● Live' : 'Off'}
                  </button>
                  <span className="ml-auto flex items-center gap-0.5 lg:ml-0">
                    <button type="button" onClick={() => copy(l.slug)} className={btnGhost}>Copy</button>
                    <button type="button" onClick={() => setEditing(l.id)} className={btnGhost}>Edit</button>
                    <button type="button" onClick={() => remove(l)} className={cn(btnGhost, 'hover:text-[#FF9C85]')}>Delete</button>
                  </span>
                </li>
              )
            )}
          </ul>
        )}
        {links!.length > 0 && (
          <p className="mt-3.5 text-[13px] text-text-disabled">
            {totalClicks.toLocaleString()} clicks in total. Link previews in chat apps count as clicks too, so treat the numbers as a rough guide.
          </p>
        )}
      </section>

      <aside aria-labelledby="new-link" className="order-1 rounded-xl border border-rule bg-paper p-5 lg:sticky lg:top-24 lg:order-2">
        <h2 id="new-link" className="mb-1 text-lg font-bold">New short link</h2>
        <p className="mb-4 text-sm text-text-tertiary">Change where it goes any time — posters and QR codes keep working.</p>
        <LinkForm initial={EMPTY} submitLabel="Create link" onSubmit={create} resetOnSuccess />
      </aside>
    </div>
  )
}

function LinkForm({
  initial,
  originalSlug,
  submitLabel,
  onSubmit,
  onCancel,
  resetOnSuccess,
}: {
  initial: Draft
  originalSlug?: string
  submitLabel: string
  onSubmit: (d: Draft) => Promise<boolean>
  onCancel?: () => void
  resetOnSuccess?: boolean
}) {
  const [d, setD] = useState<Draft>(initial)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)

  const slug = normalizeSlug(d.slug)
  const destination = d.destination.trim()
  const slugErr = slugProblem(slug)
  const destErr = destinationProblem(destination)
  const renamed = originalSlug && slug && slug !== originalSlug

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (slugErr || destErr) return
    setBusy(true)
    const ok = await onSubmit({ slug, destination, title: d.title.trim() })
    setBusy(false)
    if (ok && resetOnSuccess) {
      setD(EMPTY)
      setTried(false)
    }
  }

  const id = originalSlug ? `edit-${originalSlug}` : 'new'
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div>
        <label htmlFor={`${id}-slug`} className={labelClass}>Short link</label>
        <div className={cn('flex min-h-[42px] items-center rounded-md border bg-ink focus-within:border-link', tried && slugErr ? 'border-[#FF9C85]' : 'border-control')}>
          <span className="whitespace-nowrap pl-3.5 text-[15px] text-text-tertiary">{SHORT_HOST}/</span>
          <input
            id={`${id}-slug`}
            value={d.slug}
            onChange={(e) => setD({ ...d, slug: normalizeSlug(e.target.value, true) })}
            onBlur={() => setD((x) => ({ ...x, slug: normalizeSlug(x.slug) }))}
            placeholder="form-tham-gia"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-auto bg-transparent py-2 pr-3.5 text-[15px] text-text-primary placeholder:text-text-disabled focus:outline-none"
          />
        </div>
        {tried && slugErr ? (
          <p className="mt-1.5 text-[13px] text-[#FF9C85]">{slugErr}</p>
        ) : renamed ? (
          <p className="mt-1.5 text-[13px] text-signal">{SHORT_HOST}/{originalSlug} will stop working.</p>
        ) : (
          <p className={hintClass}>Spaces and accents are converted for you.</p>
        )}
      </div>

      <div>
        <label htmlFor={`${id}-dest`} className={labelClass}>Opens</label>
        <input
          id={`${id}-dest`}
          type="url"
          inputMode="url"
          value={d.destination}
          onChange={(e) => setD({ ...d, destination: e.target.value })}
          placeholder="https://docs.google.com/forms/…"
          autoComplete="off"
          spellCheck={false}
          className={cn(fieldClass, 'min-h-[42px]', tried && destErr && 'border-[#FF9C85]')}
        />
        {tried && destErr && <p className="mt-1.5 text-[13px] text-[#FF9C85]">{destErr}</p>}
      </div>

      <div>
        <label htmlFor={`${id}-title`} className={labelClass}>
          Note <span className="font-normal text-text-tertiary">(optional)</span>
        </label>
        <input
          id={`${id}-title`}
          value={d.title}
          onChange={(e) => setD({ ...d, title: e.target.value })}
          placeholder="Join form, Term 2 recruitment"
          className={cn(fieldClass, 'min-h-[42px]')}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Saving…' : submitLabel}</button>
        {onCancel && <button type="button" onClick={onCancel} className={btnSecondary}>Cancel</button>}
      </div>
    </form>
  )
}
