import { PageMeta } from '@/components/PageMeta/PageMeta'
import { site } from '@/content/site'

export function AboutPage() {
  return (
    <>
      <PageMeta title="About" description={`About ${site.name}, ${site.role.toLowerCase()}.`} />
      <h1>About</h1>
      <p>Placeholder bio.</p>
    </>
  )
}
