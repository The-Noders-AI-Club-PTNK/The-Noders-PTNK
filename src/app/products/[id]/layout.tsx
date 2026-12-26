import { cache } from 'react'
import { Metadata } from 'next'
import { createClient } from '@/lib/supabase'
import { generateMetadata as generateSEOMetadata, generateProjectSchema, generateBreadcrumbSchema } from '@/lib/seo'

export const revalidate = 3600

export async function generateStaticParams() {
  return []
}

interface Props {
  params: { id: string }
  children: React.ReactNode
}

// De-duplicated across generateMetadata + the structured-data component:
// React cache() collapses identical calls within a single request render.
const getProjectById = cache(async (id: string) => {
  const supabase = createClient()

  const { data: project } = await supabase
    .from('projects')
    .select(`
      *,
      thumbnail_image:images!projects_thumbnail_image_id_fkey(
        public_url,
        alt_text
      )
    `)
    .eq('id', id)
    .single()

  return project
})

// Generate dynamic metadata for each project
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = await getProjectById(params.id)

  if (!project) {
    return generateSEOMetadata({
      title: 'Project Not Found',
      noIndex: true,
    })
  }

  return generateSEOMetadata({
    title: project.title,
    description: project.description || `Check out ${project.title} - A product by The Noders Community`,
    keywords: [...(project.tech_stack || []), 'student project', 'tech project'],
    image: project.thumbnail_image?.public_url || project.thumbnail_url,
    url: `/products/${project.id}`,
  })
}

export default function ProjectLayout({ params, children }: Props) {
  return (
    <>
      {/* Add JSON-LD structured data */}
      <ProjectStructuredData id={params.id} />
      {children}
    </>
  )
}

// Server component to add structured data
async function ProjectStructuredData({ id }: { id: string }) {
  const project = await getProjectById(id)

  if (!project) return null

  const projectSchema = generateProjectSchema({
    name: project.title,
    description: project.description || '',
    url: `/products/${project.id}`,
    image: project.thumbnail_image?.public_url || project.thumbnail_url,
    dateCreated: project.created_at,
    techStack: project.tech_stack || [],
  })

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: 'Home', url: '/' },
    { name: 'Products', url: '/products' },
    { name: project.title, url: `/products/${project.id}` },
  ])

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(projectSchema)
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbSchema)
        }}
      />
    </>
  )
}
