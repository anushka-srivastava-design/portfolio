#!/usr/bin/env node
// Pre-push checks. Git runs this with: <remote-name> <remote-url>
// and writes one line per ref to stdin:
//   <local-ref> <local-sha> <remote-ref> <remote-sha>
//
// 1. Only refs/heads/main may be pushed (no other branches, no tags).
// 2. No deletions and no non-fast-forward (force) pushes.
// 3. gitleaks on exactly the commits being pushed (handles the first push).
// 4. typecheck, lint, test, build.
// 5. gitleaks on the built dist/ (catches secrets inlined from env vars).
// 6. npm audit of production dependencies.
//
// Fails closed: any error blocks the push.
import { text } from 'node:stream/consumers'
import { pathToFileURL } from 'node:url'
import { scanCommits, scanDirectory, ensureGitleaks } from './lib/gitleaks.mjs'
import { capture, HookError, npmRun, run, runHook, step } from './lib/run.mjs'

export const ALLOWED_REF = 'refs/heads/main'
const ZERO_SHA = /^0+$/

/**
 * @typedef {object} RefUpdate
 * @property {string} localRef
 * @property {string} localSha
 * @property {string} remoteRef
 * @property {string} remoteSha
 */

/**
 * @typedef {object} PushPlan
 * @property {string[]} errors    Reasons to reject the push.
 * @property {string[]} logOpts   gitleaks --log-opts values covering the pushed commits.
 */

/**
 * @typedef {object} GitQueries
 * @property {(sha: string) => boolean} commitExists        Is this commit present locally?
 * @property {(ancestor: string, descendant: string) => boolean} isAncestor
 */

/**
 * Parses pre-push stdin.
 * @param {string} input
 * @returns {RefUpdate[]}
 */
export function parsePushInput(input) {
  /** @type {RefUpdate[]} */
  const updates = []
  for (const line of input.split(/\r?\n/)) {
    if (line.trim() === '') continue
    const parts = line.trim().split(/\s+/)
    if (parts.length !== 4) {
      throw new HookError(`Unexpected pre-push input line: "${line}"`)
    }
    const [localRef = '', localSha = '', remoteRef = '', remoteSha = ''] = parts
    updates.push({ localRef, localSha, remoteRef, remoteSha })
  }
  return updates
}

/**
 * Decides whether a push is allowed and which commits to scan. Pure; exported for tests.
 * @param {readonly RefUpdate[]} updates
 * @param {string} remoteName
 * @param {GitQueries} git
 * @returns {PushPlan}
 */
export function planPush(updates, remoteName, git) {
  /** @type {string[]} */
  const errors = []
  /** @type {string[]} */
  const logOpts = []

  for (const u of updates) {
    const isDeletion = ZERO_SHA.test(u.localSha)

    if (u.remoteRef !== ALLOWED_REF) {
      const what = u.remoteRef.startsWith('refs/tags/') ? 'Tags are' : 'Other branches are'
      errors.push(
        `Push to "${u.remoteRef}" rejected. ${what} not allowed: only ${ALLOWED_REF} may be pushed.`,
      )
      continue
    }
    if (isDeletion) {
      errors.push(`Deleting "${u.remoteRef}" on the remote is not allowed.`)
      continue
    }
    if (u.localRef !== ALLOWED_REF) {
      errors.push(
        `Pushing "${u.localRef}" to main is not allowed. Commit on the local main branch and push that.`,
      )
      continue
    }

    if (ZERO_SHA.test(u.remoteSha)) {
      // First push of main: scan every commit not already on this remote.
      logOpts.push(`${u.localSha} --not --remotes=${remoteName}`)
      continue
    }
    if (u.remoteSha === u.localSha) continue // nothing new

    if (!git.commitExists(u.remoteSha) || !git.isAncestor(u.remoteSha, u.localSha)) {
      errors.push(
        `Non-fast-forward push to ${u.remoteRef} rejected (it would rewrite remote history).\n` +
          '  Run "git pull --rebase" (or "git fetch" and rebase) first. Never force-push.',
      )
      continue
    }
    logOpts.push(`${u.remoteSha}..${u.localSha}`)
  }

  return { errors, logOpts }
}

/** @type {GitQueries} */
const realGit = {
  commitExists: (sha) =>
    capture('git', ['cat-file', '-e', `${sha}^{commit}`], { allowFailure: true }).status === 0,
  isAncestor: (ancestor, descendant) => {
    const { status, stderr } = capture(
      'git',
      ['merge-base', '--is-ancestor', ancestor, descendant],
      {
        allowFailure: true,
      },
    )
    if (status === 0) return true
    if (status === 1) return false
    throw new HookError(`git merge-base failed: ${stderr.trim()}`)
  },
}

async function main() {
  const remoteName = process.argv[2] ?? 'origin'
  const updates = parsePushInput(await text(process.stdin))
  if (updates.length === 0) {
    console.log('pre-push: nothing to push.')
    return
  }

  step('Checking refs being pushed')
  const plan = planPush(updates, remoteName, realGit)
  if (plan.errors.length > 0) {
    throw new HookError(`Push blocked:\n  - ${plan.errors.join('\n  - ')}`)
  }
  console.log('  ✔ only a fast-forward of refs/heads/main')

  ensureGitleaks()
  for (const opts of plan.logOpts) scanCommits(opts)

  npmRun('typecheck')
  npmRun('lint')
  npmRun('test')
  npmRun('build')

  scanDirectory('dist')

  step('npm audit --omit=dev --audit-level=high')
  const auditStatus = run('npm', ['audit', '--omit=dev', '--audit-level=high'], {
    shell: process.platform === 'win32',
  })
  if (auditStatus !== 0) {
    throw new HookError(
      'npm audit found high/critical vulnerabilities in production dependencies (or failed to run).',
    )
  }

  console.log('\n✔ All pre-push checks passed.\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runHook(main)
}
