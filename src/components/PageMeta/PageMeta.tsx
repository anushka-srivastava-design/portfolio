import { site } from '@/content/site'

interface PageMetaProps {
  /** Page title. The site name is appended automatically. Omit on the home page. */
  title?: string
  description: string
}

/**
 * Sets the document <title> and meta description for a page.
 * Uses React 19's built-in document metadata: these elements are hoisted into <head>.
 */
export function PageMeta({ title, description }: PageMetaProps) {
  const fullTitle = title === undefined ? `${site.name} · ${site.role}` : `${title} · ${site.name}`
  return (
    <>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
    </>
  )
}
