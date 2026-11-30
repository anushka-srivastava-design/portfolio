import { Link } from 'react-router'
import { PageMeta } from '@/components/PageMeta/PageMeta'
import { site } from '@/content/site'

export function HomePage() {
  return (
    <>
      <PageMeta description={site.description} />
      <h1>{site.name}</h1>
      <p>{site.role}. Placeholder introduction.</p>
      <p>
        <Link to="/work">See selected work</Link>
      </p>
    </>
  )
}
