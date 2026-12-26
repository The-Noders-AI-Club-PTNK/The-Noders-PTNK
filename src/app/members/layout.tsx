import { Metadata } from 'next'
import { generateMetadata as generateSEOMetadata } from '@/lib/seo'

export const metadata: Metadata = generateSEOMetadata({
  title: 'Meet Our Team',
  description: 'Get to know the passionate individuals behind The Noders Community. Our diverse team brings together expertise from various fields to create amazing projects.',
  keywords: ['team members', 'developers', 'students', 'AI enthusiasts', 'PTNK members'],
  url: '/members',
})

// Cache with ISR (1 hour) instead of forcing SSR on every request
export const revalidate = 3600

export default function MembersLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
