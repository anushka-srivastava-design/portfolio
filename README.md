# Portfolio

Personal design portfolio. A static single-page app: **Vite + React + TypeScript (strict) + React Router**, styled with CSS Modules and global design tokens. There is **no backend**.

## Requirements

| Tool                                                                                                                                         | Version                          | Why                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------- |
| A Node version manager ([nvm](https://github.com/nvm-sh/nvm) on macOS/Linux, [fnm](https://github.com/Schniz/fnm) or nvm-windows on Windows) |                                  | Installs the exact Node version in `.nvmrc` |
| Node.js                                                                                                                                      | `26.13.1` (see `.nvmrc`)         | Current LTS                                 |
| npm                                                                                                                                          | `>=12.2.3 <13`                   | Enforced via `engines` + `engine-strict`    |
| [gitleaks](https://github.com/gitleaks/gitleaks)                                                                                             | `>= 8.19.0` (tested with 8.30.1) | Secret scanning in hooks and CI             |
| Git                                                                                                                                          | any recent                       |                                             |

Install gitleaks:

```bash
brew install gitleaks                     # macOS
winget install --id Gitleaks.Gitleaks     # Windows
# Linux: download a release from https://github.com/gitleaks/gitleaks/releases
```

## Setup (fresh clone)

```bash
nvm install          # reads .nvmrc (fnm: `fnm use --install-if-missing`)
npm ci               # installs exact lockfile versions AND activates the Git hooks (via "prepare": "husky")
npm run dev
```

### Git hooks and GUI clients

Husky hooks need `node` on `PATH`. GUI Git clients (VS Code, GitHub Desktop, Tower…) often don't load your shell profile, so Node from nvm/fnm is missing. Following [Husky's docs](https://typicode.github.io/husky/how-to.html#node-version-managers-and-guis), create `~/.config/husky/init.sh`:

```sh
# ~/.config/husky/init.sh
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
# fnm users instead: eval "$(fnm env)"
```

As a fallback, `.husky/ensure-node.sh` also tries nvm, fnm and Volta. If Node still can't be found, the hook **fails** and blocks the commit/push. It never silently skips.

## npm scripts

| Script                            | What it does                                                      |
| --------------------------------- | ----------------------------------------------------------------- |
| `npm run dev`                     | Vite dev server                                                   |
| `npm run build`                   | Type-check, then production build into `dist/` (no source maps)   |
| `npm run preview`                 | Serve the production build locally                                |
| `npm run typecheck`               | `tsc -b` across app, config and script projects                   |
| `npm run lint` / `lint:fix`       | ESLint (type-checked rules, React hooks, jsx-a11y), zero warnings |
| `npm run format` / `format:check` | Prettier write / check                                            |
| `npm test` / `test:watch`         | Vitest (app tests in jsdom, hook-script tests in Node)            |
| `npm run secrets:scan`            | gitleaks + secretlint over the working tree                       |
| `npm run secrets:scan-history`    | gitleaks over the full Git history (all refs)                     |
| `npm run check`                   | `format:check` → `typecheck` → `lint` → `test` → `build`          |

## Daily workflow

```
edit → npm run check → git commit → git push
```

All work is committed directly to `main`. There are no other branches, tags or pull requests.

## What the hooks check

**pre-commit** (`.husky/pre-commit`), in order:

1. `scripts/guard-staged-files.mjs` blocks staged:
   - `.env*` files (except `.env.example`)
   - keys and certificates (`*.pem`, `*.key`, `*.crt`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore`, `*.ppk`, `id_rsa*`, `id_ed25519*`, …)
   - credential files (`credentials*.json`, `service-account*.json`, `.netrc`, `*.secret`, `secrets/`)
   - raw design files (`*.psd`, `*.ai`, `*.sketch`, `*.fig`, `*.xd`, `*.indd`, Affinity files)
   - any file larger than **5 MB** (`MAX_FILE_SIZE_BYTES` at the top of the script)
   - an `.npmrc` containing an auth token or auth setting
   - an `.env.example` with any value that isn't empty or an obvious placeholder
2. **gitleaks** on the staged changes (`gitleaks:allow` comments are ignored).
3. **lint-staged**: ESLint (`--max-warnings=0`), Prettier and secretlint on the staged files.

**pre-push** (`scripts/pre-push-checks.mjs`):

1. Only `refs/heads/main` may be pushed: no other branches, no tags.
2. Branch deletions and non-fast-forward (force) pushes are rejected.
3. gitleaks on exactly the commits being pushed (including the very first push).
4. `npm run typecheck`, `lint`, `test`, `build`.
5. gitleaks on the built `dist/` (catches secrets inlined from `VITE_*` variables).
6. `npm audit --omit=dev --audit-level=high`.

Every check **fails closed**: if gitleaks, Node or Git is missing or errors, the commit/push is blocked.

**CI** (`.github/workflows/ci.yml`, on push to `main` and manual dispatch) repeats this as a backstop, because local hooks can be bypassed: `npm ci`, `npm run check`, the file guard over every tracked file, a full-history gitleaks scan, a gitleaks scan of `dist/`, and `npm audit`. Actions are pinned to commit SHAs, and the gitleaks binary is checksum-verified.

## Secrets: there must be none

This app has no backend, so **everything the frontend uses ends up in the public JavaScript bundle**. Every `VITE_*` variable is public. `.env` files may only hold non-sensitive config. If a feature needs a secret (e.g. a private API key), it needs a backend or serverless function, which is outside this project.

If a secret is ever committed: **revoke or rotate it first**. Rewriting Git history is not enough, because it may already be cloned, cached or scanned.

## Deploying

Any static host works (`npm run build`, then publish `dist/`). Because this is a client-side-routed SPA, the host **must have an SPA fallback**: every unknown path should serve `index.html` (e.g. Netlify `_redirects`: `/* /index.html 200`, Vercel `rewrites`, Cloudflare Pages does it by default). Without it, reloading `/work/project-one` returns a 404.

### Vercel

Deployed on Vercel from `main`. All build settings live in `vercel.json`:

- **Install:** `npx --yes npm@12.2.3 ci`. Vercel's Node 26 image ships npm 11, which fails this project's `engines` check (`engine-strict`), so the install runs the same npm major as local and CI. Keep the version in sync with `NPM_VERSION` in `.github/workflows/ci.yml`.
- **Build:** `npm run build` (type-check + Vite build), **output:** `dist`.
- **SPA fallback:** rewrite `/(.*)` → `/index.html`. Real files (e.g. `/assets/*`, `/robots.txt`) are still served first. Unknown URLs show the app's 404 page with an HTTP 200 status.
- **Headers:** hashed `/assets/*` are cached for a year (`immutable`), plus basic security headers. Add a Content-Security-Policy once fonts/analytics are decided.
- **Node:** Vercel takes the major from `engines.node` (`^26.0.0`). `.nvmrc` pins the exact version locally and in CI.
- **Dashboard:** import the repo, production branch `main`. No environment variables are needed. Any `VITE_*` variable you add there is public.

Vercel builds don't wait for GitHub Actions and don't run lint, tests or secret scans. The pre-push hook and CI cover those.

## Project structure

```
src/
  components/   reusable components (Layout, Image, PageMeta), each with its own CSS Module
  pages/        one component per route
  hooks/        custom React hooks
  utils/        pure helpers
  content/      typed content: site.ts, projects.ts (drives /work/:slug)
  assets/images optimised images (raw design files stay outside the repo)
  styles/       tokens.css (design tokens) and global.css (reset + base)
  test/         test setup and helpers
  routes.tsx    route table (shared by the app and the tests)
scripts/        Node (.mjs) helpers for Git hooks and secret scanning, with tests
.husky/         Git hooks
```
