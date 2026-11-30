# CLAUDE.md

Personal design portfolio: static single-page React app. **No backend, server, database or API routes.**

## Stack

- Vite 8, React 19, TypeScript 6 (strict, plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), React Router 8 (data router, `react-router` package; `RouterProvider` from `react-router/dom`)
- Styling: CSS Modules per component + global design tokens (`src/styles/tokens.css`) as CSS custom properties. Use tokens, not raw values.
- Testing: Vitest 5 (projects: `app` in jsdom, `scripts` in Node) + React Testing Library + jest-dom
- Lint/format: ESLint 9 flat config (typescript-eslint strict type-checked, react-hooks, react-refresh, jsx-a11y strict, Prettier last), Prettier
- Node 26.13.1 via nvm (`.nvmrc`), npm 12, `engine-strict`, `save-exact`
- Version notes: TypeScript is pinned to 6.0.x because typescript-eslint doesn't support TS 7 yet. ESLint is pinned to 9.x because eslint-plugin-jsx-a11y doesn't support ESLint 10 yet. Revisit both when upstream adds support.
- Import alias: `@/` → `src/`

## Structure

- `src/components/` reusable components (`Layout`, `Image`, `PageMeta`)
- `src/pages/` one component per route
- `src/routes.tsx` route table, shared by `main.tsx` and tests (`src/test/renderRoute.tsx`)
- `src/content/` typed content. `projects.ts` drives `/work/:slug`.
- `src/styles/` `tokens.css`, `global.css`
- `scripts/` Node `.mjs` hook scripts (JSDoc-typed, type-checked via `tsconfig.node.json`), tests in `scripts/__tests__/`
- `.husky/` Git hooks. `.github/workflows/ci.yml` is the CI backstop.

## Commands

- `npm run dev` / `build` / `preview`
- `npm run check` runs format:check → typecheck → lint → test → build. **Run it before every commit.**
- `npm run lint:fix`, `npm run format`, `npm run test:watch`
- `npm run secrets:scan` (working tree), `npm run secrets:scan-history` (all history)

## Rules

- **Commit straight to `main`.** No branches, tags or PRs. The pre-push hook rejects anything else.
- **Never bypass or weaken hooks or checks**: no `--no-verify`, no `HUSKY=0`, no disabling lint rules or tests to get green, no loosening allowlists. If a check fails, fix the root cause.
- **Never force-push** or rewrite pushed history.
- **Never put secrets in the frontend.** Every `VITE_*` variable and everything in `src/` ships in the public bundle. `.env` files hold non-sensitive config only. `.env.example` holds empty or placeholder values only.
- **If a secret is ever committed: revoke/rotate it first.** Rewriting history is not enough.
- Helper scripts are Node `.mjs` (cross-platform), not bash.

## Accessibility guidelines

- Semantic HTML first: landmarks (`header`/`nav`/`main`/`footer`), one `h1` per page, logical heading order.
- Every page sets its title and description with `<PageMeta>` (React 19 document metadata, no react-helmet).
- All interactive elements must be keyboard-accessible with a visible focus style (`:focus-visible` in global.css).
- Colour contrast: at least WCAG AA (4.5:1 body text, 3:1 large text/UI).
- Motion must respect `prefers-reduced-motion` (use the `--duration-*` tokens; they drop to 0).
- jsx-a11y runs in strict mode. Don't disable its rules. `role="list"` on styled lists is allowed on purpose (Safari).
- Test with role-based queries (`getByRole`) so tests double as accessibility checks.

## Image guidelines

- Always use `src/components/Image/Image.tsx`, never a bare `<img>`. It requires `alt`, `width` and `height` and defaults to `loading="lazy"` / `decoding="async"`.
- Above-the-fold images (e.g. hero): pass `loading="eager"` and `fetchPriority="high"`.
- `alt` describes content and purpose. Use `alt=""` only for decorative images.
- Optimise before committing: modern formats (AVIF/WebP), sized for display. Files over 5 MB are blocked.
- Raw design sources (`.psd`, `.fig`, `.sketch`, …) never go in the repo.
