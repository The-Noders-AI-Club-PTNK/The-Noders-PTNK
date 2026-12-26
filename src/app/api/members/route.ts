import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase'

// Public member directory API: uses anon client (RLS-scoped), never exposes
// auth emails or service-role listUsers() data, and caches on Vercel CDN.
export async function GET(request: NextRequest) {
  try {
    const supabase = createClient()

    // Get query parameters
    const searchParams = request.nextUrl.searchParams
    const role = searchParams.get('role')
    const search = searchParams.get('search')

    // Fetch public profile fields only
    let query = supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url, bio, role, social_links, contest_count, created_at, updated_at')
      .limit(100)

    if (role && role !== 'all') {
      query = query.eq('role', role)
    }

    if (search) {
      query = query.or(`full_name.ilike.%${search}%,username.ilike.%${search}%`)
    }

    const { data: profiles, error: profilesError } = await query

    if (profilesError || !profiles) {
      return NextResponse.json(
        { success: false, error: profilesError?.message || 'Failed to fetch profiles' },
        { status: 500 }
      )
    }

    const memberIds = profiles.map((p: any) => p.id)

    if (memberIds.length === 0) {
      return NextResponse.json(
        { success: true, members: [] },
        {
          headers: {
            'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60',
          },
        }
      )
    }

    // These reads only depend on `memberIds`, not on each other — run concurrently.
    const [
      { data: contributions },
      { data: posts },
      { data: certs },
      { data: taskPointRows },
    ] = await Promise.all([
      supabase
        .from('project_contributors')
        .select('user_id')
        .in('user_id', memberIds),
      supabase
        .from('posts')
        .select('author_id, view_count')
        .eq('status', 'published')
        .in('author_id', memberIds),
      supabase
        .from('certificates')
        .select('user_id')
        .in('user_id', memberIds),
      supabase
        .from('task_log_members')
        .select('member_id, points')
        .in('member_id', memberIds),
    ])

    const contributionCounts: Record<string, number> = {}
    contributions?.forEach((contrib: any) => {
      contributionCounts[contrib.user_id] = (contributionCounts[contrib.user_id] || 0) + 1
    })

    const postCounts: Record<string, number> = {}
    const postViewCounts: Record<string, number> = {}
    posts?.forEach((post: any) => {
      postCounts[post.author_id] = (postCounts[post.author_id] || 0) + 1
      postViewCounts[post.author_id] = (postViewCounts[post.author_id] || 0) + (post.view_count || 0)
    })

    const certCounts: Record<string, number> = {}
    certs?.forEach((cert: any) => {
      certCounts[cert.user_id] = (certCounts[cert.user_id] || 0) + 1
    })

    const totalPointsMap: Record<string, number> = {}
    const taskCountMap: Record<string, number> = {}
    taskPointRows?.forEach((row: any) => {
      totalPointsMap[row.member_id] = (totalPointsMap[row.member_id] || 0) + (row.points || 0)
      taskCountMap[row.member_id] = (taskCountMap[row.member_id] || 0) + 1
    })

    // Map members with their public data
    const membersWithData = profiles.map((member: any) => ({
      ...member,
      contributed_projects: Array(contributionCounts[member.id] || 0).fill({}),
      posts_count: postCounts[member.id] || 0,
      certificate_count: certCounts[member.id] || 0,
      total_post_views: postViewCounts[member.id] || 0,
      total_points: totalPointsMap[member.id] || 0,
      task_count: taskCountMap[member.id] || 0,
      total_contributions: (contributionCounts[member.id] || 0) + (postCounts[member.id] || 0)
    }))

    // Sort: Admins first, then by total points
    const sortedMembers = membersWithData.sort((a: any, b: any) => {
      if (a.role === 'admin' && b.role !== 'admin') return -1
      if (a.role !== 'admin' && b.role === 'admin') return 1
      if ((b.total_points || 0) !== (a.total_points || 0)) {
        return (b.total_points || 0) - (a.total_points || 0)
      }
      return b.total_contributions - a.total_contributions
    })

    return NextResponse.json(
      { success: true, members: sortedMembers },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60',
        },
      }
    )
  } catch (error: any) {
    console.error('Error fetching members:', error)
    return NextResponse.json(
      { success: false, error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
