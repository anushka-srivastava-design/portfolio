import { Link } from 'react-router'
import { PageMeta } from '@/components/PageMeta/PageMeta'

export function NotFoundPage() {
  return (
    <>
      <PageMeta title="Page not found" description="The page you were looking for doesn't exist." />
      <h1>Page not found</h1>
      <p>The page you were looking for doesn&apos;t exist or has moved.</p>
      <p>
        <Link to="/">Go to the home page</Link>
      </p>
    </>
  )
}
