/**
 * Portfolio projects. Each entry gets a case study page at /work/:slug.
 * Slugs must be lowercase, URL-safe and unique (enforced by projects.test.ts).
 */
export interface Project {
  /** URL segment, e.g. "project-one" → /work/project-one */
  readonly slug: string
  readonly title: string
  /** One or two sentences, used on the work index and as the page meta description. */
  readonly summary: string
  readonly year: number
  readonly role: string
  readonly tags: readonly string[]
}

export const projects: readonly Project[] = [
  {
    slug: 'project-one',
    title: 'Project One',
    summary: 'Placeholder case study. Replace with a real project summary.',
    year: 2026,
    role: 'Lead Designer',
    tags: ['Research', 'UX', 'UI'],
  },
  {
    slug: 'project-two',
    title: 'Project Two',
    summary: 'Another placeholder case study. Replace with a real project summary.',
    year: 2025,
    role: 'Product Designer',
    tags: ['Design Systems', 'Prototyping'],
  },
]

export function getProjectBySlug(slug: string | undefined): Project | undefined {
  if (slug === undefined) return undefined
  return projects.find((project) => project.slug === slug)
}
