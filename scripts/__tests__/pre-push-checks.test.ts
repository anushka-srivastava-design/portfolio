import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ALLOWED_REF, parsePushInput, planPush } from '../pre-push-checks.mjs'

const ZERO = '0'.repeat(40)
const A = 'a'.repeat(40)
const B = 'b'.repeat(40)
const C = 'c'.repeat(40)

/** Fake history: A is the parent of B. C is unrelated (e.g. rewritten remote history). */
const fakeGit = {
  commitExists: (sha: string) => [A, B, C].includes(sha),
  isAncestor: (ancestor: string, descendant: string) =>
    ancestor === descendant || (ancestor === A && descendant === B),
}

function plan(input: string) {
  return planPush(parsePushInput(input), 'origin', fakeGit)
}

describe('pre-push: parsePushInput', () => {
  it('parses one line per ref and ignores blank lines', () => {
    expect(parsePushInput(`refs/heads/main ${B} refs/heads/main ${A}\n\n`)).toEqual([
      { localRef: 'refs/heads/main', localSha: B, remoteRef: 'refs/heads/main', remoteSha: A },
    ])
  })

  it('treats empty stdin as nothing to push', () => {
    expect(parsePushInput('')).toEqual([])
  })

  it('rejects malformed input (fails closed)', () => {
    expect(() => parsePushInput('garbage')).toThrow(/Unexpected pre-push input/)
  })
})

describe('pre-push: planPush', () => {
  it('allows a fast-forward push of main and scans exactly the new commits', () => {
    expect(plan(`refs/heads/main ${B} refs/heads/main ${A}`)).toEqual({
      errors: [],
      logOpts: [`${A}..${B}`],
    })
  })

  it('handles the first push (remote ref does not exist yet)', () => {
    expect(plan(`refs/heads/main ${B} refs/heads/main ${ZERO}`)).toEqual({
      errors: [],
      logOpts: [`${B} --not --remotes=origin`],
    })
  })

  it('scans nothing when the remote is already up to date', () => {
    expect(plan(`refs/heads/main ${B} refs/heads/main ${B}`)).toEqual({ errors: [], logOpts: [] })
  })

  it('rejects pushing to any branch other than main', () => {
    const result = plan(`refs/heads/feature ${B} refs/heads/feature ${ZERO}`)
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toMatch(/refs\/heads\/feature.*Other branches are not allowed/)
  })

  it('rejects pushing tags', () => {
    const result = plan(`refs/tags/v1.0.0 ${B} refs/tags/v1.0.0 ${ZERO}`)
    expect(result.errors[0]).toMatch(/Tags are not allowed/)
  })

  it('rejects pushing another local branch onto main', () => {
    const result = plan(`refs/heads/feature ${B} ${ALLOWED_REF} ${A}`)
    expect(result.errors[0]).toMatch(/Pushing "refs\/heads\/feature" to main/)
  })

  it('rejects deleting main', () => {
    const result = plan(`(delete) ${ZERO} refs/heads/main ${A}`)
    expect(result.errors[0]).toMatch(/Deleting "refs\/heads\/main"/)
  })

  it('rejects a force push that rewrites history', () => {
    const result = plan(`refs/heads/main ${A} refs/heads/main ${B}`)
    expect(result.errors[0]).toMatch(/Non-fast-forward/)
  })

  it('rejects a push when the remote has commits we do not have locally', () => {
    const unknown = 'd'.repeat(40)
    const result = plan(`refs/heads/main ${B} refs/heads/main ${unknown}`)
    expect(result.errors[0]).toMatch(/Non-fast-forward/)
  })

  it('handles SHA-256 repositories (64-char zero SHA)', () => {
    const zero256 = '0'.repeat(64)
    expect(plan(`refs/heads/main ${B} refs/heads/main ${zero256}`).logOpts).toHaveLength(1)
  })

  it('rejects the whole push if any ref is not allowed', () => {
    const result = plan(
      `refs/heads/main ${B} refs/heads/main ${A}\nrefs/tags/v1 ${B} refs/tags/v1 ${ZERO}`,
    )
    expect(result.errors).toHaveLength(1)
  })
})

describe('pre-push: CLI with simulated stdin', () => {
  const script = resolve(import.meta.dirname, '../pre-push-checks.mjs')

  function runHook(stdin: string) {
    return spawnSync(process.execPath, [script, 'origin', 'git@example.com:me/repo.git'], {
      input: stdin,
      encoding: 'utf8',
    })
  }

  it('blocks a push to a non-main branch before running any other check', () => {
    const result = runHook(`refs/heads/feature ${B} refs/heads/feature ${ZERO}\n`)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Push blocked')
    expect(result.stdout).not.toContain('npm run')
  })

  it('blocks a force push (remote commit unknown locally)', () => {
    const result = runHook(`refs/heads/main ${B} refs/heads/main ${'e'.repeat(40)}\n`)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Non-fast-forward')
  })

  it('blocks malformed input', () => {
    const result = runHook('not valid input\n')
    expect(result.status).toBe(1)
  })

  it('does nothing when there is nothing to push', () => {
    const result = runHook('')
    expect(result.status).toBe(0)
  })
})
