import { Link } from 'react-router'
import { PageMeta } from '@/components/PageMeta/PageMeta'
import { projects } from '@/content/projects'

export function WorkPage() {
  return (
    <>
      <PageMeta title="Work" description="Selected projects and case studies." />
      <h1>Work</h1>
      <ul role="list">
        {projects.map((project) => (
          <li key={project.slug}>
            <h2>
              <Link to={`/work/${project.slug}`}>{project.title}</Link>
            </h2>
            <p>{project.summary}</p>
          </li>
        ))}
      </ul>
    </>
  )
}
