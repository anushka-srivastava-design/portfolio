import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { PageMeta } from '@/components/PageMeta/PageMeta'
import { NotFoundPage } from './NotFoundPage'

/** Error boundary for all routes (configured in routes.tsx). */
export function RouteErrorPage() {
  const error = useRouteError()

  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFoundPage />
  }

  if (import.meta.env.DEV) {
    console.error(error)
  }

  return (
    <div role="alert">
      <PageMeta title="Something went wrong" description="An unexpected error occurred." />
      <h1>Something went wrong</h1>
      <p>Sorry, this page couldn&apos;t be displayed. Please try again.</p>
      <p>
        <Link to="/">Go to the home page</Link>
      </p>
    </div>
  )
}
