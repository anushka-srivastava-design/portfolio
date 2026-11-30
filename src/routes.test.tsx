import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { projects } from '@/content/projects'
import { site } from '@/content/site'
import { renderRoute } from '@/test/renderRoute'

describe('app', () => {
  it('renders the layout with navigation and main landmark', () => {
    renderRoute('/')
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
  })
})

describe('routes', () => {
  const cases = [
    { path: '/', heading: site.name, title: `${site.name} · ${site.role}` },
    { path: '/work', heading: 'Work', title: `Work · ${site.name}` },
    { path: '/about', heading: 'About', title: `About · ${site.name}` },
  ]

  it.each(cases)('$path renders its page and sets the title', async ({ path, heading, title }) => {
    renderRoute(path)
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(document.title).toBe(title)
    expect(document.querySelector('meta[name="description"]')).toHaveAttribute('content')
  })

  it('shows the 404 page for an unknown route', async () => {
    renderRoute('/this-route-does-not-exist')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument()
  })

  it('shows the 404 page for an unknown project slug', async () => {
    renderRoute('/work/not-a-real-project')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument()
  })

  it.each(projects.map((p) => [p.slug, p] as const))(
    'project slug "%s" resolves to its case study',
    async (slug, project) => {
      renderRoute(`/work/${slug}`)
      expect(
        await screen.findByRole('heading', { level: 1, name: project.title }),
      ).toBeInTheDocument()
      expect(document.title).toBe(`${project.title} · ${site.name}`)
    },
  )

  it('links every project from the work index', async () => {
    renderRoute('/work')
    for (const project of projects) {
      expect(await screen.findByRole('link', { name: project.title })).toHaveAttribute(
        'href',
        `/work/${project.slug}`,
      )
    }
  })
})
