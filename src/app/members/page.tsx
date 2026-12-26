import { createClient } from '@/lib/supabase'
import { MembersTermView, type PublicMemberItem } from '@/components/members/MembersTermView'
import { currentTerm, fetchTermsData, type TermsData } from '@/lib/terms'

export const revalidate = 3600

interface ProfileRow {
  id: string
  full_name: string | null
  username: string | null
  avatar_url: string | null
  bio: string | null
  role: 'admin' | 'member'
  contest_count: number | null
}

async function getData() {
  const supabase: any = createClient()
  const [profiles, posts, credits, projects, terms] = await Promise.all([
    supabase.from('profiles').select('id, full_name, username, avatar_url, bio, role, contest_count'),
    supabase.from('posts').select('author_id').eq('status', 'published'),
    supabase.from('project_contributors').select('user_id'),
    supabase.from('projects').select('id', { count: 'exact', head: true }).in('status', ['active', 'completed']),
    fetchTermsData(supabase),
  ])
  const count = (rows: any[] | null, key: string) =>
    (rows || []).reduce<Record<string, number>>((acc, r) => ((acc[r[key]] = (acc[r[key]] || 0) + 1), acc), {})
  const postsBy = count(posts.data, 'author_id')
  const productsBy = count(credits.data, 'user_id')
  const members: PublicMemberItem[] = ((profiles.data as ProfileRow[]) || []).map((p) => ({
    ...p,
    name: p.full_name || p.username || 'Member',
    products: productsBy[p.id] || 0,
    posts: postsBy[p.id] || 0,
    contests: p.contest_count || 0,
  }))
  return { members, totalPosts: (posts.data || []).length, totalProducts: projects.count || 0, terms: terms as TermsData }
}

export default async function MembersPage() {
  const { members, totalPosts, totalProducts, terms: all } = await getData()
  // A term that hasn't started yet (being set up, or a start that failed) stays off the public page
  const started = currentTerm(all)
  const terms = { ...all, terms: all.terms.filter((t) => !started || t.is_current || t.number < started.number) }

  return (
    <MembersTermView
      members={members}
      totalPosts={totalPosts}
      totalProducts={totalProducts}
      terms={terms}
    />
  )
}
