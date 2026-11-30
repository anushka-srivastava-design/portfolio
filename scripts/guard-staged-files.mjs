#!/usr/bin/env node
// Pre-commit guard: blocks staged files that must never be committed.
//
// Checks the STAGED version of each file (what will actually be committed),
// not the working tree. Exits 1 with a clear explanation if anything is blocked.
// Fails closed: if Git can't be queried, the commit is blocked.
//
// Usage:
//   node scripts/guard-staged-files.mjs            staged files (pre-commit hook)
//   node scripts/guard-staged-files.mjs --tracked  every file tracked at HEAD (CI backstop)
import { basename, extname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { capture, HookError, runHook, step } from './lib/run.mjs'

/** Maximum size of a single staged file. Optimise images or host large media elsewhere. */
export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB

const KEY_AND_CERT_EXTENSIONS = new Set([
  '.pem',
  '.key',
  '.crt',
  '.cer',
  '.der',
  '.p12',
  '.pfx',
  '.jks',
  '.keystore',
  '.ppk',
  '.asc',
  '.gpg',
])
const SSH_KEY_NAME = /^id_(rsa|dsa|ecdsa|ed25519)/i

const DESIGN_SOURCE_EXTENSIONS = new Set([
  '.psd',
  '.ai',
  '.sketch',
  '.fig',
  '.xd',
  '.indd',
  '.afdesign',
  '.afphoto',
  '.afpub',
])

const CREDENTIAL_FILE_NAME =
  /^(credentials.*\.json|service-account.*\.json|client_secret.*\.json|\.netrc|.*\.secret)$/i

/** Any npm auth setting (tokens, basic auth, passwords), with or without a registry scope. */
const NPMRC_AUTH_SETTING = /^\s*(?:\/\/[^\s=]*:)?_(?:authToken|auth|password)\s*=/im
/** npm access token format (npm_ + 36 chars), even outside an auth setting. */
const NPM_TOKEN = /\bnpm_[A-Za-z0-9]{36}\b/

/**
 * Values allowed in .env.example: empty, or an obvious placeholder.
 * Anything else "looks real" and is blocked.
 */
const PLACEHOLDER_VALUE =
  /^(?:<[^<>]*>|\$\{[^}]*\}|your[-_ ].*|example|https?:\/\/(?:www\.)?example\.(?:com|org|net)(?:[/:?#].*)?|localhost|https?:\/\/localhost(?::\d+)?(?:\/.*)?|changeme|change[-_]me|replace[-_]?me|placeholder|todo|x{3,}|\*{3,}|\.{3})$/i

/**
 * @typedef {object} StagedFile
 * @property {string} path   Repo-relative path using forward slashes.
 * @property {number} size   Size in bytes of the staged blob.
 * @property {() => string} readContent  Reads the staged content (called only when needed).
 */

/**
 * @typedef {object} Violation
 * @property {string} path
 * @property {string} reason
 * @property {string} fix
 */

/**
 * Finds .env.example lines whose values look real.
 * @param {string} content
 * @returns {string[]} the offending variable names
 */
export function findRealLookingEnvValues(content) {
  /** @type {string[]} */
  const offenders = []
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line === '' || line.startsWith('#')) continue
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line)
    if (!match) {
      offenders.push(line.slice(0, 40))
      continue
    }
    const name = match[1] ?? ''
    let value = (match[2] ?? '').trim()
    // Strip an inline comment from unquoted values.
    // ("KEY= # note" → empty; "KEY=abc#123" keeps the # because it isn't preceded by a space.)
    if (!/^["']/.test(value)) value = value.replace(/(?:^|\s+)#.*$/, '').trim()
    // Strip surrounding quotes.
    value = value.replace(/^(["'])(.*)\1$/, '$2').trim()
    if (value !== '' && !PLACEHOLDER_VALUE.test(value)) offenders.push(name)
  }
  return offenders
}

/**
 * Pure check of a list of staged files. Exported for tests.
 * @param {readonly StagedFile[]} files
 * @returns {Violation[]}
 */
export function checkStagedFiles(files) {
  /** @type {Violation[]} */
  const violations = []

  for (const file of files) {
    const path = file.path.replace(/\\/g, '/')
    const name = basename(path)
    const lowerName = name.toLowerCase()
    const ext = extname(lowerName)

    // 1. Environment files (only .env.example may be committed).
    if (lowerName.startsWith('.env') && lowerName !== '.env.example') {
      violations.push({
        path,
        reason: 'Environment files must not be committed (only .env.example is allowed).',
        fix:
          `git restore --staged "${path}"  (keep it local; it is in .gitignore).\n` +
          '    Remember: every VITE_* value is public. Never put secrets in .env files.',
      })
    }

    // 2. Keys and certificates.
    if (KEY_AND_CERT_EXTENSIONS.has(ext) || SSH_KEY_NAME.test(name)) {
      violations.push({
        path,
        reason: 'Private keys and certificates must never be committed.',
        fix:
          `git restore --staged "${path}" and move it out of the project.\n` +
          '    If this key was ever pushed anywhere, revoke and replace it.',
      })
    }

    // 3. Credential files.
    if (CREDENTIAL_FILE_NAME.test(name) || /(^|\/)secrets\//i.test(path)) {
      violations.push({
        path,
        reason: 'Credential files must never be committed.',
        fix:
          `git restore --staged "${path}" and keep credentials outside the repo.\n` +
          '    This is a static frontend: it must not use any credentials at all.',
      })
    }

    // 4. Raw design source files.
    if (DESIGN_SOURCE_EXTENSIONS.has(ext)) {
      violations.push({
        path,
        reason: 'Raw design source files belong outside the repo.',
        fix:
          `git restore --staged "${path}" and keep it in your design tool / cloud drive.\n` +
          '    Export optimised images (WebP/AVIF/PNG/SVG) into src/assets/images instead.',
      })
    }

    // 5. Large files.
    if (file.size > MAX_FILE_SIZE_BYTES) {
      const mb = (file.size / 1024 / 1024).toFixed(1)
      const limit = (MAX_FILE_SIZE_BYTES / 1024 / 1024).toFixed(0)
      violations.push({
        path,
        reason: `File is ${mb} MB, over the ${limit} MB limit.`,
        fix:
          `git restore --staged "${path}", then optimise it (e.g. resize and convert to\n` +
          '    WebP/AVIF with Squoosh or sharp), or host large video on a media service.',
      })
    }

    // 6. .npmrc containing auth tokens.
    if (lowerName === '.npmrc') {
      const content = file.readContent()
      if (NPMRC_AUTH_SETTING.test(content) || NPM_TOKEN.test(content)) {
        violations.push({
          path,
          reason: '.npmrc contains an npm auth setting or token.',
          fix:
            'Remove the _authToken/_auth/_password line. This project needs no npm auth.\n' +
            '    If the token was real, revoke it at npmjs.com → Access Tokens.',
        })
      }
    }

    // 7. .env.example with real-looking values.
    if (lowerName === '.env.example') {
      const offenders = findRealLookingEnvValues(file.readContent())
      if (offenders.length > 0) {
        violations.push({
          path,
          reason: `.env.example has values that look real: ${offenders.join(', ')}`,
          fix:
            'Leave values empty (KEY=) or use an obvious placeholder (KEY=<your-value>).\n' +
            '    If a real secret was in this file, revoke/rotate it.',
        })
      }
    }
  }

  return violations
}

/**
 * Formats violations for the terminal.
 * @param {readonly Violation[]} violations
 * @returns {string}
 */
export function formatViolations(violations) {
  const lines = [`Commit blocked: ${String(violations.length)} problem(s) in staged files.\n`]
  for (const v of violations) {
    lines.push(`  ✖ ${v.path}\n    ${v.reason}\n    Fix: ${v.fix}\n`)
  }
  return lines.join('\n')
}

/** Reads the staged file list (added, copied, modified, renamed, type-changed) from Git. */
function readStagedFiles() {
  const out = capture('git', ['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMRT'])
  const paths = out.stdout.split('\0').filter(Boolean)
  return paths.map((path) => ({
    path,
    size: Number(capture('git', ['cat-file', '-s', `:${path}`]).stdout.trim()),
    readContent: () => capture('git', ['show', `:${path}`]).stdout,
  }))
}

/**
 * Reads every file tracked at HEAD (CI backstop for commits made with hooks bypassed).
 * Uses `git ls-tree --long`, whose -z output is "<mode> <type> <sha> <size>\t<path>".
 */
function readTrackedFiles() {
  const out = capture('git', ['ls-tree', '-r', '-z', '--long', 'HEAD'])
  return out.stdout
    .split('\0')
    .filter(Boolean)
    .flatMap((entry) => {
      const tab = entry.indexOf('\t')
      const [, type = '', , size = ''] = entry.slice(0, tab).trim().split(/\s+/)
      const path = entry.slice(tab + 1)
      if (type !== 'blob') return [] // submodules have no content here
      return [
        {
          path,
          size: Number(size),
          readContent: () => capture('git', ['show', `HEAD:${path}`]).stdout,
        },
      ]
    })
}

function main() {
  const mode = process.argv[2] ?? '--staged'
  if (mode !== '--staged' && mode !== '--tracked') {
    throw new HookError(`Unknown option "${mode}". Use --staged (default) or --tracked.`)
  }
  const tracked = mode === '--tracked'
  step(tracked ? 'Guard: checking all files tracked at HEAD' : 'Guard: checking staged files')
  const files = tracked ? readTrackedFiles() : readStagedFiles()
  for (const f of files) {
    if (!Number.isFinite(f.size)) throw new HookError(`Could not read the size of ${f.path}.`)
  }
  const violations = checkStagedFiles(files)
  if (violations.length > 0) {
    const note = tracked
      ? '\nThese files are already COMMITTED. Remove them with "git rm --cached <file>" and\n' +
        'commit. If any contained a real secret, revoke/rotate it first: rewriting history is not enough.\n'
      : ''
    throw new HookError(formatViolations(violations) + note)
  }
  console.log(`  ✔ ${String(files.length)} ${tracked ? 'tracked' : 'staged'} file(s) OK`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runHook(main)
}
