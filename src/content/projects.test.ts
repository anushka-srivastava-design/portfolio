import { describe, expect, it } from 'vitest'
import { getProjectBySlug, projects } from './projects'

describe('projects content', () => {
  it('has at least one project', () => {
    expect(projects.length).toBeGreaterThan(0)
  })

  it('has unique slugs', () => {
    const slugs = projects.map((p) => p.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
  })

  it.each(projects.map((p) => p.slug))('slug "%s" is lowercase and URL-safe', (slug) => {
    expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  })

  it.each(projects.map((p) => p.slug))('slug "%s" resolves with getProjectBySlug', (slug) => {
    expect(getProjectBySlug(slug)?.slug).toBe(slug)
  })

  it('returns undefined for unknown or missing slugs', () => {
    expect(getProjectBySlug('nope')).toBeUndefined()
    expect(getProjectBySlug(undefined)).toBeUndefined()
  })
})
