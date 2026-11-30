import { Link, useParams } from 'react-router'
import { PageMeta } from '@/components/PageMeta/PageMeta'
import { getProjectBySlug } from '@/content/projects'
import { NotFoundPage } from './NotFoundPage'

export function CaseStudyPage() {
  const { slug } = useParams()
  const project = getProjectBySlug(slug)

  if (!project) return <NotFoundPage />

  return (
    <article>
      <PageMeta title={project.title} description={project.summary} />
      <h1>{project.title}</h1>
      <p>{project.summary}</p>
      <dl>
        <dt>Year</dt>
        <dd>{project.year}</dd>
        <dt>Role</dt>
        <dd>{project.role}</dd>
        <dt>Focus</dt>
        <dd>{project.tags.join(', ')}</dd>
      </dl>
      <p>
        <Link to="/work">Back to all work</Link>
      </p>
    </article>
  )
}
