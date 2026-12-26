import { cache } from 'react'
import { Metadata } from 'next'
import { createClient } from '@/lib/supabase'
import { generateMetadata as generateSEOMetadata, generatePersonSchema, generateBreadcrumbSchema } from '@/lib/seo'

export const revalidate = 3600

export async function generateStaticParams() {
  return []
}

interface Props {
  params: { id: string }
  children: React.ReactNode
}

// De-duplicated across generateMetadata + MemberStructuredData within a render.
const getMemberForLayout = cache(async (id: string) => {
  const supabase = createClient()

  const { data: member } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .single()

  return member
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const member = await getMemberForLayout(params.id)

  if (!member) {
    return generateSEOMetadata({
      title: 'Member Not Found',
      noIndex: true,
    })
  }

  return generateSEOMetadata({
    title: member.full_name || member.username,
    description: member.bio || `${member.full_name || member.username} - Member of The Noders Community technology club`,
    keywords: ['team member', 'developer', 'PTNK student'],
    image: member.avatar_url,
    url: `/members/${member.id}`,
    type: 'profile',
  })
}

export default function MemberLayout({ params, children }: Props) {
  return (
    <>
      <MemberStructuredData id={params.id} />
      {children}
    </>
  )
}

async function MemberStructuredData({ id }: { id: string }) {
  const member = await getMemberForLayout(id)

  if (!member) return null

  const personSchema = generatePersonSchema({
    name: member.full_name || member.username,
    username: member.username,
    bio: member.bio,
    image: member.avatar_url,
    url: `/members/${member.id}`,
  })

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: 'Home', url: '/' },
    { name: 'Members', url: '/members' },
    { name: member.full_name || member.username, url: `/members/${member.id}` },
  ])

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
    </>
  )
}
