import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient, createTokenClient } from '@/lib/supabase'

// GET /api/posts/[id] - Get specific post with blocks
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params

    const authHeader = request.headers.get('authorization')
    const token = authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.replace('Bearer ', '')
      : null
    const supabase: any = token ? createTokenClient(token) : createClient()

    // Get post with author and thumbnail
    const { data: post, error: postError } = await supabase
      .from('posts')
      .select(`
        *,
        author:profiles!posts_author_id_fkey(
          id,
          username,
          full_name,
          avatar_url
        ),
        thumbnail_image:images!posts_thumbnail_image_id_fkey(
          id,
          filename,
          public_url,
          width,
          height,
          alt_text
        )
      `)
      .eq('id', id)
      .single()

    if (postError || !post) {
      return NextResponse.json(
        { success: false, error: 'Post not found' },
        { status: 404 }
      )
    }

    // Get blocks
    const { data: blocks } = await supabase
      .from('post_blocks')
      .select('*')
      .eq('post_id', id)
      .order('order_index', { ascending: true })

    // Fetch images for image blocks efficiently (single query)
    const imageIds = blocks
      ?.filter((b: any) => b.type === 'image' && b.content)
      .map((b: any) => (b.content as any).image_id)
      .filter(Boolean) || []

    // Create a Map for O(1) lookup instead of array.find()
    const imageMap = new Map()
    if (imageIds.length > 0) {
      const { data: imageData } = await supabase
        .from('images')
        .select('id, public_url, alt_text, width, height')
        .in('id', imageIds)

      imageData?.forEach((img: any) => imageMap.set(img.id, img))
    }

    // Add image data to blocks using Map for faster lookup
    const blocksWithImages = blocks?.map((block: any) => {
      if (block.type === 'image' && block.content) {
        const imageId = (block.content as any).image_id
        return {
          ...block,
          image: imageMap.get(imageId) || null
        }
      }
      return block
    })

    // Get related posts
    const relatedPostIds = [post.related_post_id_1, post.related_post_id_2].filter(Boolean)
    let relatedPosts: any[] = []

    if (relatedPostIds.length > 0) {
      const { data } = await supabase
        .from('posts')
        .select(`
          id,
          slug,
          title,
          summary,
          category,
          thumbnail_image:images!posts_thumbnail_image_id_fkey(
            public_url
          )
        `)
        .in('id', relatedPostIds)
        .eq('status', 'published')

      relatedPosts = data || []
    }

    // Check if user has upvoted (if authenticated)
    let userHasUpvoted = false
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.replace('Bearer ', '')
      const { data: { user } } = await supabase.auth.getUser(token)

      if (user) {
        const { data: upvote } = await supabase
          .from('post_upvotes')
          .select('id')
          .eq('post_id', id)
          .eq('user_id', user.id)
          .single()

        userHasUpvoted = !!upvote
      }
    }

    return NextResponse.json({
      success: true,
      post,
      blocks: blocksWithImages || [],
      related_posts: relatedPosts,
      user_has_upvoted: userHasUpvoted
    })

  } catch (error) {
    console.error('Error fetching post:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// PUT /api/posts/[id] - Update post
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params

    // Check authentication
    const authHeader = request.headers.get('authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: No auth token provided' },
        { status: 401 }
      )
    }

    const token = authHeader.replace('Bearer ', '')

    // Verify user
    const authClient: any = createClient()
    const { data: { user }, error: authError } = await authClient.auth.getUser(token)
    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Invalid token' },
        { status: 401 }
      )
    }

    // Create token-scoped client for RLS
    const supabase: any = createTokenClient(token)

    // Check if post exists and get user role
    const { data: post, error: checkError } = await supabase
      .from('posts')
      .select('author_id, status, slug, thumbnail_image_id, featured')
      .eq('id', id)
      .single()

    if (checkError || !post) {
      return NextResponse.json(
        { success: false, error: 'Post not found' },
        { status: 404 }
      )
    }

    // Check if user is author OR admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    const isAdmin = profile?.role === 'admin'
    const isAuthor = post.author_id === user.id

    if (!isAuthor && !isAdmin) {
      return NextResponse.json(
        { success: false, error: 'You do not have permission to update this post' },
        { status: 403 }
      )
    }

    // Parse request body
    const updates = await request.json()
    const allowedFields = [
      'title', 'title_vi', 'summary', 'summary_vi', 'thumbnail_image_id', 'category', 'slug',
      'status', 'related_post_id_1', 'related_post_id_2', 'reading_time', 'featured', 'published_at',
      'created_at', 'updated_at'
    ]

    // Filter only allowed fields
    const postUpdates: any = {}
    Object.keys(updates).forEach(key => {
      if (allowedFields.includes(key)) {
        postUpdates[key] = updates[key]
      }
    })

    if ('featured' in postUpdates && !isAdmin) {
      return NextResponse.json(
        { success: false, error: 'Only admins can pin a post to the homepage hero' },
        { status: 403 }
      )
    }

    // Validate if updating title or summary
    if (postUpdates.title && postUpdates.title.length > 100) {
      return NextResponse.json(
        { success: false, error: 'Title must be 100 characters or less' },
        { status: 400 }
      )
    }

    if (postUpdates.title_vi && postUpdates.title_vi.length > 100) {
      return NextResponse.json(
        { success: false, error: 'Vietnamese title must be 100 characters or less' },
        { status: 400 }
      )
    }

    if (postUpdates.summary && postUpdates.summary.length > 500) {
      return NextResponse.json(
        { success: false, error: 'Summary must be 500 characters or less' },
        { status: 400 }
      )
    }

    if (postUpdates.summary_vi && postUpdates.summary_vi.length > 500) {
      return NextResponse.json(
        { success: false, error: 'Vietnamese summary must be 500 characters or less' },
        { status: 400 }
      )
    }

    const normalizeDateField = (field: 'created_at' | 'published_at' | 'updated_at') => {
      if (!(field in postUpdates)) {
        return null
      }

      const fieldValue = postUpdates[field]

      if (fieldValue === '' || fieldValue === null) {
        postUpdates[field] = null
        return null
      }

      if (typeof fieldValue !== 'string') {
        return `${field} has invalid format`
      }

      const normalized = /^\d{4}-\d{2}-\d{2}$/.test(fieldValue)
        ? `${fieldValue}T12:00:00.000Z`
        : fieldValue

      const parsedDate = new Date(normalized)
      if (Number.isNaN(parsedDate.getTime())) {
        return `${field} has invalid format`
      }

      postUpdates[field] = parsedDate.toISOString()
      return null
    }

    const dateFields: Array<'created_at' | 'published_at' | 'updated_at'> = ['created_at', 'published_at', 'updated_at']
    for (const field of dateFields) {
      const dateFieldError = normalizeDateField(field)
      if (dateFieldError) {
        return NextResponse.json(
          { success: false, error: dateFieldError },
          { status: 400 }
        )
      }
    }

    // Auto-regenerate slug if title is updated and current slug is "untitled-..."
    if (postUpdates.title && post.slug?.startsWith('untitled-')) {
      let newSlug = postUpdates.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')

      // Ensure slug is unique
      const { data: existing } = await supabase
        .from('posts')
        .select('slug')
        .like('slug', `${newSlug}%`)
        .neq('id', id)

      if (existing && existing.length > 0) {
        const existingSlugs = new Set(existing.map((p: any) => p.slug))
        if (existingSlugs.has(newSlug)) {
          let counter = 2
          while (existingSlugs.has(`${newSlug}-${counter}`)) {
            counter++
          }
          newSlug = `${newSlug}-${counter}`
        }
      }

      postUpdates.slug = newSlug
    }

    // If publishing, set published_at
    if (postUpdates.status === 'published' && post.status !== 'published' && !postUpdates.published_at) {
      postUpdates.published_at = new Date().toISOString()
    }

    // Keep hero pin valid: only one published post with a thumbnail can be pinned
    const nextStatus = postUpdates.status ?? post.status
    const nextThumbnailId = 'thumbnail_image_id' in postUpdates
      ? postUpdates.thumbnail_image_id
      : post.thumbnail_image_id

    if (postUpdates.featured === true) {
      if (nextStatus !== 'published' || !nextThumbnailId) {
        return NextResponse.json(
          { success: false, error: 'Only published posts with a thumbnail image can be pinned to the hero' },
          { status: 400 }
        )
      }

      const { error: unpinError } = await supabase
        .from('posts')
        .update({ featured: false })
        .eq('featured', true)
        .neq('id', id)

      if (unpinError) {
        return NextResponse.json(
          { success: false, error: 'Failed to replace currently pinned hero post: ' + unpinError.message },
          { status: 500 }
        )
      }
    } else if (post.featured && (nextStatus !== 'published' || !nextThumbnailId)) {
      postUpdates.featured = false
    }

    // Update post
    const { data: updatedPost, error: updateError } = await supabase
      .from('posts')
      .update(postUpdates)
      .eq('id', id)
      .select()
      .single()

    if (updateError) {
      return NextResponse.json(
        { success: false, error: 'Failed to update post: ' + updateError.message },
        { status: 500 }
      )
    }

    revalidatePath('/')
    revalidatePath('/posts')

    return NextResponse.json({
      success: true,
      message: 'Post updated successfully',
      post: updatedPost
    })

  } catch (error) {
    console.error('Error updating post:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// DELETE /api/posts/[id] - Delete post
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params

    // Check authentication
    const authHeader = request.headers.get('authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: No auth token provided' },
        { status: 401 }
      )
    }

    const token = authHeader.replace('Bearer ', '')

    // Verify user
    const authClient: any = createClient()
    const { data: { user }, error: authError } = await authClient.auth.getUser(token)
    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Invalid token' },
        { status: 401 }
      )
    }

    // Create token-scoped client for RLS
    const supabase: any = createTokenClient(token)

    // Check if post exists and get user role
    const { data: post, error: checkError } = await supabase
      .from('posts')
      .select('author_id')
      .eq('id', id)
      .single()

    if (checkError || !post) {
      return NextResponse.json(
        { success: false, error: 'Post not found' },
        { status: 404 }
      )
    }

    // Check if user is author OR admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    const isAdmin = profile?.role === 'admin'
    const isAuthor = post.author_id === user.id

    if (!isAuthor && !isAdmin) {
      return NextResponse.json(
        { success: false, error: 'Only post authors or admins can delete posts' },
        { status: 403 }
      )
    }

    // Delete post (blocks and upvotes will be cascade deleted)
    const { error: deleteError } = await supabase
      .from('posts')
      .delete()
      .eq('id', id)

    if (deleteError) {
      return NextResponse.json(
        { success: false, error: 'Failed to delete post: ' + deleteError.message },
        { status: 500 }
      )
    }

    revalidatePath('/')
    revalidatePath('/posts')

    return NextResponse.json({
      success: true,
      message: 'Post deleted successfully'
    })

  } catch (error) {
    console.error('Error deleting post:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}