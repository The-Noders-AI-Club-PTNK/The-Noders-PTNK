import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase'
import { requireAdmin } from '@/lib/adminAuth'
import { DUPLICATE_EMAIL_ERROR, isDuplicateEmailAuthError, isEmail } from '@/lib/accounts'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const access = await requireAdmin(request)
    if ('error' in access) return access.error

    const body = await request.json().catch(() => null)
    const rawEmail = typeof body?.email === 'string' ? body.email : ''
    const email = rawEmail.trim().toLowerCase()
    const password = typeof body?.password === 'string' ? body.password : ''
    const profileData = body?.profileData && typeof body.profileData === 'object' ? body.profileData : null
    const fullName = typeof profileData?.full_name === 'string' ? profileData.full_name.trim() : ''
    const username = typeof profileData?.username === 'string' ? profileData.username.trim() : ''

    if (!email || !password || !fullName || !username) {
      const missingFields = []
      if (!email) missingFields.push('email')
      if (!password) missingFields.push('password')
      if (!fullName) missingFields.push('full_name')
      if (!username) missingFields.push('username')

      return NextResponse.json(
        { success: false, error: `Missing required fields: ${missingFields.join(', ')}` },
        { status: 400 }
      )
    }

    if (!isEmail(email)) {
      return NextResponse.json(
        { success: false, error: 'Please provide a valid email address.' },
        { status: 400 }
      )
    }

    if (password.length < 6) {
      return NextResponse.json(
        { success: false, error: 'Password must be at least 6 characters long.' },
        { status: 400 }
      )
    }

    const adminClient = createAdminClient()

    // Check username availability upfront (also enforced by profiles.username UNIQUE constraint)
    const { data: existingProfile, error: usernameCheckError } = await adminClient
      .from('profiles')
      .select('username')
      .eq('username', username)
      .maybeSingle()

    if (usernameCheckError) {
      console.error('CreateUser API: Error checking username:', usernameCheckError.message)
      return NextResponse.json(
        { success: false, error: 'Unable to verify username availability. Please try again.' },
        { status: 500 }
      )
    }

    if (existingProfile) {
      return NextResponse.json(
        { success: false, error: 'This username is already taken. Please choose another one.' },
        { status: 409 }
      )
    }

    // Rely on Supabase Auth / auth.users atomic uniqueness constraint rather than
    // a paginated listUsers() pre-check to avoid missing users > 50 and race conditions.
    const { data: newUser, error: createAuthError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        username,
      },
    })

    if (createAuthError) {
      if (isDuplicateEmailAuthError(createAuthError)) {
        return NextResponse.json(
          { success: false, code: 'email_exists', error: DUPLICATE_EMAIL_ERROR },
          { status: 409 }
        )
      }

      if (
        createAuthError.code === 'invalid_email' ||
        createAuthError.message.toLowerCase().includes('invalid email')
      ) {
        return NextResponse.json(
          { success: false, error: 'Please provide a valid email address.' },
          { status: 400 }
        )
      }

      console.error('CreateUser API: Failed to create auth user:', createAuthError.message)
      return NextResponse.json(
        { success: false, error: 'Failed to create account. Please try again.' },
        { status: 500 }
      )
    }

    if (!newUser.user) {
      console.error('CreateUser API: No user returned from auth creation')
      return NextResponse.json(
        { success: false, error: 'Failed to create account. Please try again.' },
        { status: 500 }
      )
    }

    const role = profileData?.role === 'admin' ? 'admin' : 'member'
    const profileInsertData = {
      id: newUser.user.id,
      username,
      full_name: fullName,
      avatar_url: typeof profileData?.avatar_url === 'string' ? profileData.avatar_url : null,
      bio: typeof profileData?.bio === 'string' ? profileData.bio : null,
      role,
      social_links:
        profileData?.social_links && typeof profileData.social_links === 'object'
          ? profileData.social_links
          : {},
    }

    const { data: newProfile, error: profileInsertError } = await adminClient
      .from('profiles')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .insert(profileInsertData as any)
      .select()
      .single()

    if (profileInsertError) {
      console.error('CreateUser API: Failed to create profile:', profileInsertError.message)

      // Clean up auth user if profile creation failed
      const { error: deleteError } = await adminClient.auth.admin.deleteUser(newUser.user.id)
      if (deleteError) {
        console.error('CreateUser API: Failed to clean up auth user:', deleteError.message)
      }

      if (profileInsertError.code === '23505') {
        return NextResponse.json(
          { success: false, error: 'This username is already taken. Please choose another one.' },
          { status: 409 }
        )
      }

      return NextResponse.json(
        { success: false, error: 'Failed to create user profile. Please try again.' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      message: 'User created successfully',
      user: {
        id: newUser.user.id,
        email: newUser.user.email,
        profile: newProfile,
      },
    })
  } catch (error) {
    console.error('CreateUser API: Unexpected error:', error)
    return NextResponse.json(
      { success: false, error: 'An unexpected error occurred. Please try again.' },
      { status: 500 }
    )
  }
}
