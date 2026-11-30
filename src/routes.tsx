import type { RouteObject } from 'react-router'
import { Layout } from '@/components/Layout/Layout'
import { AboutPage } from '@/pages/AboutPage'
import { CaseStudyPage } from '@/pages/CaseStudyPage'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { RouteErrorPage } from '@/pages/RouteErrorPage'
import { WorkPage } from '@/pages/WorkPage'

/**
 * All app routes. Shared by main.tsx (browser router) and the tests (memory router).
 *
 * Two error boundaries:
 * - the outer one catches errors in the Layout itself;
 * - the inner, pathless one catches errors in any page and keeps the Layout (nav) visible.
 */
export const routes: RouteObject[] = [
  {
    path: '/',
    Component: Layout,
    ErrorBoundary: RouteErrorPage,
    children: [
      {
        ErrorBoundary: RouteErrorPage,
        children: [
          { index: true, Component: HomePage },
          { path: 'work', Component: WorkPage },
          { path: 'work/:slug', Component: CaseStudyPage },
          { path: 'about', Component: AboutPage },
          { path: '*', Component: NotFoundPage },
        ],
      },
    ],
  },
]
